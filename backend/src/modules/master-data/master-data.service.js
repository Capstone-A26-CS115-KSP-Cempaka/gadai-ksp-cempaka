import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';

/**
 * Master Data katalog untuk pengurus: merek, model, tahun & harga, riwayat harga
 * (FR-04 sisi ubah, FR-04a, FR-04b). Modul: master-data · Penanggung jawab: Daniel
 * Varian belum dikelola di sini (tidak termasuk tugas Minggu 1).
 */

// Satu konfigurasi per entitas supaya aturan CRUD-nya sama persis.
const KONFIG = {
  merek: {
    tabel: 'merekBarang',
    induk: 'jenis_barang_id',
    riwayat: 'merek', // nilai RiwayatNilaiAcuan.entitas (kolom maks 12 karakter)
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
    sertakan: { nilai_acuan: { where: { varian_id: null }, orderBy: { tahun: 'desc' } } },
    terpakai: (tx, id) =>
      Promise.all([
        tx.nilaiAcuanModel.count({ where: { model_id: id } }),
        tx.pengajuanGadai.count({ where: { model_id: id } }),
      ]),
  },
  'nilai-acuan': {
    tabel: 'nilaiAcuanModel',
    induk: 'model_id',
    riwayat: 'model_tahun',
    urut: [{ tahun: 'desc' }],
    filter: { varian_id: null },
    terpakai: (tx, id) =>
      Promise.all([tx.pengajuanGadai.count({ where: { nilai_acuan_model_id: id } })]),
  },
};

/** BigInt dari DB → number supaya bisa dikirim sebagai JSON (termasuk baris tahun di dalam model). */
const keJson = (b) => {
  if (Array.isArray(b.nilai_acuan)) return { ...b, nilai_acuan: b.nilai_acuan.map(keJson) };
  return b.nilai_acuan != null ? { ...b, nilai_acuan: Number(b.nilai_acuan) } : b;
};

/** Galat Prisma yang dikenal → galat seragam. */
function terjemahkan(err) {
  if (err.code === 'P2002') return AppError.conflict('Data dengan nama/tahun ini sudah ada.');
  if (err.code === 'P2003') return AppError.badRequest('Data induk tidak ditemukan.');
  return err;
}

/**
 * Daftar satu entitas, termasuk yang nonaktif.
 * @param {'merek'|'model'|'nilai-acuan'} entitas
 * @param {{ jenis_barang_id?: number, merek_id?: number, model_id?: number }} q
 */
export async function daftar(entitas, q) {
  const k = KONFIG[entitas];
  const where = { ...k.filter };
  if (q[k.induk]) where[k.induk] = q[k.induk];
  const baris = await prisma[k.tabel].findMany({
    where,
    orderBy: k.urut ?? [{ nama: 'asc' }],
    ...(k.sertakan && { include: k.sertakan }),
  });
  return baris.map(keJson);
}

/** Tambah satu baris. @throws {AppError} 409 duplikat, 400 induk tidak ada */
export async function buat(entitas, data) {
  const k = KONFIG[entitas];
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
export async function ubah(entitas, id, { alasan, ...data }, penggunaId) {
  const k = KONFIG[entitas];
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
            entitas: k.riwayat,
            entitas_id: id,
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
    if (k.riwayat)
      jumlah.push(
        await tx.riwayatNilaiAcuan.count({ where: { entitas: k.riwayat, entitas_id: id } }),
      );
    if (jumlah.some((n) => n > 0)) throw AppError.conflict('Data sudah dipakai, nonaktifkan saja.');
    await tx[k.tabel].delete({ where: { id } });
    return { id };
  });
}

/** Riwayat perubahan harga satu merek / baris tahun, terbaru dulu (FR-04b). */
export async function riwayat({ entitas, entitas_id }) {
  const baris = await prisma.riwayatNilaiAcuan.findMany({
    where: { entitas, entitas_id },
    orderBy: { diubah_pada: 'desc' },
    include: { pengubah: { select: { username: true } } },
  });
  return baris.map(({ pengubah, ...r }) => ({
    ...r,
    nilai_lama: Number(r.nilai_lama),
    nilai_baru: Number(r.nilai_baru),
    diubah_oleh: pengubah.username,
  }));
}
