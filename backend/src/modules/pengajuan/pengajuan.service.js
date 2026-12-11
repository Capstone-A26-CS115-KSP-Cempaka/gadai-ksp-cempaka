import crypto from 'node:crypto';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { encryptBuffer } from '../../utils/crypto.js';
import { jenisBerkas } from '../../utils/jenisBerkas.js';
import { awalanKode, kodeBerikutnya } from '../../utils/kodeDokumen.js';
import { ambilBerkasPrivat } from '../berkas/berkas.service.js';
import { acuanBarang, bacaParameter } from '../katalog/katalog.service.js';
import { tandaiKedaluwarsa } from './pengajuan.kedaluwarsa.js';

/**
 * Logika pengajuan gadai sisi anggota: buat, daftar, detail, batal (FR-34, FR-35, BR-11 – BR-16).
 * Modul: pengajuan · Penanggung jawab: Hafizh
 * Review & peninjauan oleh pengurus milik Daniel.
 */

const STATUS_AKTIF = ['diajukan', 'diterima']; // dihitung untuk batas BR-13
export const ENTITAS_BARANG = ['foto_barang', 'dokumen_pendukung']; // KTP sengaja tidak termasuk
const rupiah = (n) => `Rp${n.toLocaleString('id-ID')}`;

/**
 * Anggota milik akun yang sedang masuk.
 * @param {number} penggunaId id dari token
 * @returns {Promise<{ id: number, status_akun: string }>}
 * @throws {AppError} 403 bila akun bukan anggota
 */
async function anggotaDari(penggunaId) {
  const anggota = await prisma.anggota.findUnique({
    where: { pengguna_id: penggunaId },
    select: { id: true, status_akun: true },
  });
  if (!anggota) throw AppError.forbidden();
  return anggota;
}

/**
 * Membuat pengajuan berstatus Diajukan dengan snapshot acuan (BR-16) dan berkasnya.
 * Status akun dibaca dari DB, bukan token, supaya akun yang baru dinonaktifkan langsung tertolak.
 *
 * @param {number} penggunaId
 * @param {object} data body yang lolos Joi (pengajuanBody)
 * @param {{ foto: { buffer: Buffer, size: number }[], dokumen: { buffer: Buffer, size: number }[] }} berkas
 *   isi sudah dicek controller (foto JPG/PNG, dokumen JPG/PNG/PDF)
 * @returns {Promise<{ kode: string, status: 'diajukan', estimasi_taksiran: number, pinjaman_maks: number,
 *   pinjaman_min: number, estimasi_bunga: number, sumber_acuan: string }>}
 * @throws {AppError} 403 akun belum Aktif, 400 isian tidak sesuai, 409 sudah 3 pengajuan aktif
 */
export async function buatPengajuan(penggunaId, data, berkas) {
  const anggota = await anggotaDari(penggunaId);
  if (anggota.status_akun !== 'aktif') {
    throw AppError.forbidden(
      'Akun Anda belum aktif. Pengajuan gadai bisa dibuat setelah akun aktif.',
    );
  }

  const acuan = await acuanBarang({
    merek_id: data.merek_id,
    model_id: data.model_id,
    tahun: data.tahun_barang,
    jumlah: data.jumlah,
  });
  const salah = (field, message) =>
    AppError.badRequest('Data yang dikirim belum sesuai.', [{ field, message }]);
  if (acuan.jenis.id !== data.jenis_barang_id) {
    throw salah('merek_id', 'Merek tidak sesuai dengan jenis barang.');
  }
  if (acuan.jenis.pakai_tahun && data.model_id && !data.tahun_barang) {
    throw salah('tahun_barang', 'Isi tahun barang.');
  }
  if (data.pinjaman_diminta < acuan.pinjaman_min) {
    throw salah('pinjaman_diminta', `Pinjaman minimal adalah ${rupiah(acuan.pinjaman_min)}`);
  }
  if (data.pinjaman_diminta > acuan.pinjaman_maks) {
    throw salah('pinjaman_diminta', `Pinjaman maksimal adalah ${rupiah(acuan.pinjaman_maks)}`);
  }

  const { maks_pengajuan_aktif: maksAktif } = await bacaParameter(['maks_pengajuan_aktif']);
  await tandaiKedaluwarsa({ anggota_id: anggota.id }); // yang kedaluwarsa tidak dihitung kuota

  try {
    return await prisma.$transaction(async (tx) => {
      // shortcut: dua kiriman di saat yang sama bisa sama-sama lolos hitungan ini;
      // cukup untuk satu anggota di satu peramban, ganti dengan kunci baris bila jadi masalah.
      // Gadai aktif ikut dihitung: gadai aktif + pengajuan berjalan paling banyak maksAktif.
      const [aktif, gadaiAktif] = await Promise.all([
        tx.pengajuanGadai.count({
          where: { anggota_id: anggota.id, status: { in: STATUS_AKTIF } },
        }),
        tx.transaksiGadai.count({ where: { anggota_id: anggota.id, status: 'gadai_aktif' } }),
      ]);
      if (aktif + gadaiAktif >= maksAktif) {
        throw AppError.conflict(
          `Maksimal ${maksAktif} gadai aktif dan pengajuan berjalan sekaligus. Saat ini Anda punya ${gadaiAktif} gadai aktif dan ${aktif} pengajuan berjalan.`,
        );
      }

      const awalan = awalanKode('PG');
      const terakhir = await tx.pengajuanGadai.findFirst({
        where: { kode: { startsWith: awalan } },
        orderBy: { kode: 'desc' },
        select: { kode: true },
      });
      const kode = kodeBerikutnya(awalan, terakhir?.kode ?? null);

      const pengajuan = await tx.pengajuanGadai.create({
        data: {
          kode,
          anggota_id: anggota.id,
          jenis_barang_id: data.jenis_barang_id,
          merek_id: data.merek_id,
          // Model tercatat lewat baris nilai acuan; bila memakai nilai merek, cukup di nama_barang_snap.
          nilai_acuan_model_id: acuan.nilai_acuan_model_id,
          tahun_barang: data.tahun_barang ?? null,
          jumlah: data.jumlah,
          deskripsi: data.deskripsi,
          nama_barang_snap: acuan.nama_barang,
          nilai_acuan_snap: BigInt(acuan.nilai_acuan),
          persen_snap: acuan.persen,
          sumber_acuan: acuan.sumber_acuan,
          estimasi_taksiran: BigInt(acuan.taksiran),
          pinjaman_maks: BigInt(acuan.pinjaman_maks),
          pinjaman_min: BigInt(acuan.pinjaman_min),
          pinjaman_diminta: BigInt(data.pinjaman_diminta),
          estimasi_bunga: BigInt(acuan.estimasi_bunga),
          setuju_ketentuan: true,
          status: 'diajukan',
          sumber_data: 'asli',
        },
        select: { id: true },
      });

      const simpan = (entitas) => (f) => ({
        entitas,
        entitas_id: pengajuan.id,
        nama_acak: crypto.randomBytes(16).toString('hex'),
        mime: jenisBerkas(f.buffer),
        ukuran: f.size,
        isi: encryptBuffer(f.buffer), // berkas privat, tanpa URL publik (BR-26)
        sha256: crypto.createHash('sha256').update(f.buffer).digest('hex'),
      });
      await tx.berkas.createMany({
        data: [
          ...berkas.foto.map(simpan('foto_barang')),
          ...berkas.dokumen.map(simpan('dokumen_pendukung')),
        ],
      });

      return {
        kode,
        status: 'diajukan',
        estimasi_taksiran: acuan.taksiran,
        pinjaman_maks: acuan.pinjaman_maks,
        pinjaman_min: acuan.pinjaman_min,
        estimasi_bunga: acuan.estimasi_bunga,
        sumber_acuan: acuan.sumber_acuan,
      };
    });
  } catch (err) {
    // shortcut: dua pengajuan di detik yang sama bisa berebut nomor PG; dibalas 409 agar dikirim ulang.
    if (err.code === 'P2002') {
      throw AppError.conflict('Pengajuan sedang diproses bersamaan. Coba kirim ulang.');
    }
    throw err;
  }
}

export const PILIH = {
  id: true,
  kode: true,
  status: true,
  jenis_barang_id: true,
  merek_id: true,
  tahun_barang: true,
  jumlah: true,
  deskripsi: true,
  nama_barang_snap: true,
  nilai_acuan_snap: true,
  persen_snap: true,
  sumber_acuan: true,
  pinjaman_min: true,
  pinjaman_maks: true,
  pinjaman_diminta: true,
  estimasi_bunga: true,
  diajukan_pada: true,
  diterima_pada: true,
  batas_kedatangan: true,
  ditinjau_pada: true,
  alasan_tolak: true,
  tahap_tolak: true,
  jenis_barang: { select: { nama: true, satuan: true } },
  merek: { select: { nama: true } },
  nilai_acuan_model: { select: { model_id: true } },
  transaksi: { select: { kode: true, tanggal_gadai: true } },
};

/** Baris DB → JSON untuk anggota (BigInt & Decimal jadi angka). */
export const keJson = (p) => ({
  kode: p.kode,
  status: p.status,
  nama_barang: p.nama_barang_snap,
  jenis_barang_id: p.jenis_barang_id,
  jenis: p.jenis_barang.nama,
  satuan: p.jenis_barang.satuan,
  merek_id: p.merek_id,
  merek: p.merek.nama,
  model_id: p.nilai_acuan_model?.model_id ?? null,
  tahun_barang: p.tahun_barang,
  jumlah: Number(p.jumlah),
  deskripsi: p.deskripsi,
  nilai_acuan: Number(p.nilai_acuan_snap),
  persen: Number(p.persen_snap),
  sumber_acuan: p.sumber_acuan,
  pinjaman_min: Number(p.pinjaman_min),
  pinjaman_maks: Number(p.pinjaman_maks),
  pinjaman_diminta: Number(p.pinjaman_diminta),
  estimasi_bunga: Number(p.estimasi_bunga),
  diajukan_pada: p.diajukan_pada,
  diterima_pada: p.diterima_pada,
  batas_kedatangan: p.batas_kedatangan,
  ditinjau_pada: p.ditinjau_pada,
  alasan_tolak: p.alasan_tolak,
  tahap_tolak: p.tahap_tolak,
  transaksi: p.transaksi
    ? { kode: p.transaksi.kode, tanggal_gadai: p.transaksi.tanggal_gadai }
    : null,
});

/**
 * Pengajuan milik anggota yang masuk, terbaru dulu (A08 Pengajuan Saya).
 * @param {number} penggunaId
 * @returns {Promise<{ pengajuan: object[], maks_aktif: number, gadai_aktif: number }>}
 */
export async function daftarPengajuanSaya(penggunaId) {
  const anggota = await anggotaDari(penggunaId);
  await tandaiKedaluwarsa({ anggota_id: anggota.id });
  const baris = await prisma.pengajuanGadai.findMany({
    where: { anggota_id: anggota.id },
    orderBy: { diajukan_pada: 'desc' },
    select: PILIH,
  });
  const [{ maks_pengajuan_aktif }, gadaiAktif] = await Promise.all([
    bacaParameter(['maks_pengajuan_aktif']),
    prisma.transaksiGadai.count({ where: { anggota_id: anggota.id, status: 'gadai_aktif' } }),
  ]);
  return {
    pengajuan: baris.map(keJson),
    maks_aktif: maks_pengajuan_aktif,
    gadai_aktif: gadaiAktif,
  };
}

/**
 * Detail satu pengajuan milik anggota (A09), termasuk id foto & dokumen untuk dimuat terpisah.
 * Pengajuan milik orang lain dibalas 404 supaya kode orang lain tidak bisa ditebak.
 * @param {number} penggunaId
 * @param {string} kode PG-YYMM-NNNN
 * @throws {AppError} 404 bila tidak ada / bukan miliknya
 */
export async function detailPengajuanSaya(penggunaId, kode) {
  const anggota = await anggotaDari(penggunaId);
  await tandaiKedaluwarsa({ kode, anggota_id: anggota.id });
  const p = await prisma.pengajuanGadai.findFirst({
    where: { kode, anggota_id: anggota.id },
    select: PILIH,
  });
  if (!p) throw AppError.notFound('Pengajuan tidak ditemukan.');
  const berkas = await prisma.berkas.findMany({
    where: { entitas_id: p.id, entitas: { in: ENTITAS_BARANG } },
    orderBy: { id: 'asc' },
    select: { id: true, entitas: true, mime: true },
  });
  const pilih = (e) => berkas.filter((b) => b.entitas === e).map(({ id, mime }) => ({ id, mime }));
  return {
    ...keJson(p),
    berkas: { foto: pilih('foto_barang'), dokumen: pilih('dokumen_pendukung') },
  };
}

/**
 * Isi foto/dokumen dari pengajuan milik anggota sendiri (FR-46, BR-26).
 * entitas & entitas_id ikut dicek karena id berkas berurutan dan mudah ditebak: KTP dan
 * berkas anggota lain dibalas 404.
 * @param {number} penggunaId
 * @param {string} kode PG-YYMM-NNNN
 * @param {number} id id berkas
 * @returns {Promise<{ id: number, mime: string, ukuran: number, buffer: Buffer }>}
 * @throws {AppError} 404 bila pengajuan atau berkas bukan miliknya
 */
export async function berkasPengajuanSaya(penggunaId, kode, id) {
  const anggota = await anggotaDari(penggunaId);
  const p = await prisma.pengajuanGadai.findFirst({
    where: { kode, anggota_id: anggota.id },
    select: { id: true },
  });
  const berkas =
    p &&
    (await prisma.berkas.findFirst({
      where: { id, entitas_id: p.id, entitas: { in: ENTITAS_BARANG } },
      select: { id: true },
    }));
  if (!berkas) throw AppError.notFound('Berkas tidak ditemukan.');
  return ambilBerkasPrivat(berkas.id);
}

/**
 * Membatalkan pengajuan milik sendiri; hanya saat Diajukan (FR-35, BR-11).
 * @param {number} penggunaId
 * @param {string} kode
 * @returns {Promise<{ kode: string, status: 'dibatalkan' }>}
 * @throws {AppError} 404 bukan miliknya, 409 status sudah bukan Diajukan
 */
export async function batalkanPengajuan(penggunaId, kode) {
  const anggota = await anggotaDari(penggunaId);
  // Syarat status ikut di WHERE supaya tidak bertabrakan dengan pengurus yang sedang mereview.
  const { count } = await prisma.pengajuanGadai.updateMany({
    where: { kode, anggota_id: anggota.id, status: 'diajukan' },
    data: { status: 'dibatalkan' },
  });
  if (count === 1) return { kode, status: 'dibatalkan' };

  const ada = await prisma.pengajuanGadai.findFirst({
    where: { kode, anggota_id: anggota.id },
    select: { id: true },
  });
  if (!ada) throw AppError.notFound('Pengajuan tidak ditemukan.');
  throw AppError.conflict('Pengajuan hanya bisa dibatalkan saat berstatus Diajukan.');
}
