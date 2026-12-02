import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';

/**
 * Master Data katalog untuk pengurus: jenis barang, merek, model, tahun & harga, riwayat harga
 * (FR-04 sisi ubah, FR-04a, FR-04b). Modul: master-data · Penanggung jawab: Daniel
 *
 * Skema v2: baris tahun nonaktif (aktif = false) berarti tahun itu tidak diterima. Kontrak API lama
 * tetap dilayani: respons baris tahun menyertakan `status_terima` turunan dari `aktif`, dan body
 * yang masih mengirim `status_terima` dipetakan ke `aktif`.
 */

// Satu konfigurasi per entitas supaya aturan CRUD-nya sama persis.
const KONFIG = {
  jenis: {
    tabel: 'jenisBarang',
    urut: [{ id: 'asc' }],
    terpakai: (tx, id) =>
      Promise.all([
        tx.merekBarang.count({ where: { jenis_barang_id: id } }),
        tx.pengajuanGadai.count({ where: { jenis_barang_id: id } }),
        tx.transaksiGadai.count({ where: { jenis_barang_id: id } }),
      ]),
  },
  merek: {
    tabel: 'merekBarang',
    induk: 'jenis_barang_id',
    riwayat: 'merek_id', // kolom rujukan di RiwayatNilaiAcuan
    sertakan: { _count: { select: { model: true } } },
    terpakai: (tx, id) =>
      Promise.all([
        tx.modelBarang.count({ where: { merek_id: id } }),
        tx.pengajuanGadai.count({ where: { merek_id: id } }),
      ]),
  },
  model: {
    tabel: 'modelBarang',
    induk: 'merek_id',
    // Baris tahun & harga ikut dimuat supaya halaman tidak memanggil API per model.
    sertakan: { nilai_acuan: { orderBy: { tahun: 'desc' } } },
    terpakai: (tx, id) =>
      Promise.all([
        tx.nilaiAcuanModel.count({ where: { model_id: id } }),
        tx.pengajuanGadai.count({ where: { nilai_acuan_model: { model_id: id } } }),
      ]),
  },
  'nilai-acuan': {
    tabel: 'nilaiAcuanModel',
    induk: 'model_id',
    riwayat: 'nilai_acuan_model_id',
    urut: [{ tahun: 'desc' }],
    terpakai: (tx, id) =>
      Promise.all([tx.pengajuanGadai.count({ where: { nilai_acuan_model_id: id } })]),
  },
};

/** Kolom rujukan RiwayatNilaiAcuan untuk nilai `entitas` di API riwayat harga. */
const KOLOM_RIWAYAT = { merek: 'merek_id', model_tahun: 'nilai_acuan_model_id' };

/**
 * BigInt dari DB → number supaya bisa dikirim sebagai JSON (termasuk baris tahun di dalam model).
 * Baris tahun (punya `tahun`) diberi `status_terima` turunan dari `aktif` untuk kontrak API lama.
 */
const keJson = (b) => {
  if (Array.isArray(b.nilai_acuan)) return { ...b, nilai_acuan: b.nilai_acuan.map(keJson) };
  const hasil = b.nilai_acuan != null ? { ...b, nilai_acuan: Number(b.nilai_acuan) } : { ...b };
  // Decimal Prisma terkirim sebagai string; halaman butuh angka.
  if (b.persen_pinjaman_maks != null) hasil.persen_pinjaman_maks = Number(b.persen_pinjaman_maks);
  if (b.tahun != null) hasil.status_terima = b.aktif === false ? 'tidak_diterima' : 'diterima';
  return hasil;
};

/**
 * Body lama yang mengirim `status_terima` → kolom `aktif`. Baris nonaktif bila salah satu menyatakan
 * begitu (`aktif: false` atau `tidak_diterima`); status lain dianggap diterima.
 */
const petakanStatus = ({ status_terima, ...data }) =>
  status_terima === undefined
    ? data
    : { ...data, aktif: data.aktif !== false && status_terima !== 'tidak_diterima' };

/** Galat Prisma yang dikenal → galat seragam. */
function terjemahkan(err) {
  if (err.code === 'P2002') return AppError.conflict('Data dengan nama/tahun ini sudah ada.');
  if (err.code === 'P2003') return AppError.badRequest('Data induk tidak ditemukan.');
  return err;
}

/**
 * Daftar satu entitas, termasuk yang nonaktif.
 * @param {'jenis'|'merek'|'model'|'nilai-acuan'} entitas
 * @param {{ jenis_barang_id?: number, merek_id?: number, model_id?: number }} q
 */
export async function daftar(entitas, q) {
  const k = KONFIG[entitas];
  const where = {};
  if (q[k.induk]) where[k.induk] = q[k.induk];
  const baris = await prisma[k.tabel].findMany({
    where,
    orderBy: k.urut ?? [{ nama: 'asc' }],
    ...(k.sertakan && { include: k.sertakan }),
  });
  return baris.map(keJson);
}

/** Tambah satu baris. @throws {AppError} 409 duplikat, 400 induk tidak ada */
export async function buat(entitas, body) {
  const k = KONFIG[entitas];
  const data = petakanStatus(body);
  try {
    const baris = await prisma[k.tabel].create({
      data: {
        ...data,
        ...(data.nilai_acuan != null && { nilai_acuan: BigInt(data.nilai_acuan) }),
        ...(entitas === 'nilai-acuan' && { ditinjau_pada: new Date() }),
      },
    });
    return keJson(baris);
  } catch (err) {
    throw terjemahkan(err);
  }
}

/**
 * Ubah satu baris. Bila harga berubah: alasan wajib dan riwayat dicatat di transaksi yang sama.
 * @throws {AppError} 404 tidak ada, 400 alasan kosong, 409 duplikat
 */
export async function ubah(entitas, id, { alasan, ...body }, penggunaId) {
  const k = KONFIG[entitas];
  const data = petakanStatus(body);
  try {
    return await prisma.$transaction(async (tx) => {
      const lama = await tx[k.tabel].findUnique({ where: { id } });
      if (!lama) throw AppError.notFound();

      const hargaBerubah =
        Boolean(k.riwayat) &&
        data.nilai_acuan != null &&
        BigInt(data.nilai_acuan) !== BigInt(lama.nilai_acuan);
      if (hargaBerubah && !alasan) {
        throw AppError.badRequest('Data yang dikirim belum sesuai.', [
          { field: 'alasan', message: 'Alasan perubahan harga wajib diisi.' },
        ]);
      }

      const baris = await tx[k.tabel].update({
        where: { id },
        data: {
          ...data,
          ...(data.nilai_acuan != null && { nilai_acuan: BigInt(data.nilai_acuan) }),
          ...(entitas === 'nilai-acuan' && { diubah_pada: new Date() }),
          // Harga yang disimpan ulang dianggap sudah ditinjau hari ini (penanda > 90 hari di UI).
          ...(entitas === 'nilai-acuan' &&
            data.nilai_acuan != null && { ditinjau_pada: new Date() }),
        },
      });
      if (hargaBerubah) {
        await tx.riwayatNilaiAcuan.create({
          data: {
            [k.riwayat]: id,
            nilai_lama: BigInt(lama.nilai_acuan),
            nilai_baru: BigInt(data.nilai_acuan),
            alasan,
            diubah_oleh: penggunaId,
          },
        });
      }
      return keJson(baris);
    });
  } catch (err) {
    throw terjemahkan(err);
  }
}

/** Hapus permanen hanya bila belum dipakai. @throws {AppError} 404, 409 sudah dipakai */
export async function hapus(entitas, id) {
  const k = KONFIG[entitas];
  return prisma.$transaction(async (tx) => {
    const ada = await tx[k.tabel].findUnique({ where: { id }, select: { id: true } });
    if (!ada) throw AppError.notFound();
    const jumlah = await k.terpakai(tx, id);
    // Baris yang sudah punya riwayat harga juga dianggap dipakai, agar riwayatnya tidak yatim.
    if (k.riwayat) jumlah.push(await tx.riwayatNilaiAcuan.count({ where: { [k.riwayat]: id } }));
    if (jumlah.some((n) => n > 0)) throw AppError.conflict('Data sudah dipakai, nonaktifkan saja.');
    await tx[k.tabel].delete({ where: { id } });
    return { id };
  });
}

/** Riwayat perubahan harga satu merek / baris tahun, terbaru dulu (FR-04b). */
export async function riwayat({ entitas, entitas_id }) {
  const baris = await prisma.riwayatNilaiAcuan.findMany({
    where: { [KOLOM_RIWAYAT[entitas]]: entitas_id },
    orderBy: { diubah_pada: 'desc' },
    include: { pengubah: { select: { username: true } } },
  });
  // Bentuk respons sama seperti sebelum skema v2: entitas + entitas_id.
  return baris.map(({ pengubah, merek_id: _m, nilai_acuan_model_id: _n, ...r }) => ({
    ...r,
    entitas,
    entitas_id,
    nilai_lama: Number(r.nilai_lama),
    nilai_baru: Number(r.nilai_baru),
    diubah_oleh: pengubah.username,
  }));
}
