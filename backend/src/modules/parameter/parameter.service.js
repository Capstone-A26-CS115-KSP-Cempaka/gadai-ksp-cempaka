import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { PARAMETER, RENTANG_PERSEN } from './parameter.validation.js';

/**
 * Melihat dan mengubah parameter gadai serta persentase pinjaman per jenis barang (FR-05).
 * Modul: parameter · Penanggung jawab: Hafizh
 *
 * Perhitungan membacanya lewat bacaParameter (katalog.service.js) tanpa cache, jadi perubahan
 * langsung berlaku. Pengajuan & transaksi lama memakai snapshot-nya sendiri (BR-17).
 */

const PILIH = {
  kunci: true,
  nilai: true,
  diubah_pada: true,
  pengubah: { select: { username: true } },
};

const keJson = (kunci, p) => ({
  kunci,
  nilai: p ? Number(p.nilai) : null,
  ...PARAMETER[kunci],
  diubah_oleh: p?.pengubah.username ?? null,
  diubah_pada: p?.diubah_pada ?? null,
});

const PILIH_JENIS = { id: true, nama: true, persen_pinjaman_maks: true, aktif: true };
const keJsonJenis = (j) => ({ ...j, persen_pinjaman_maks: Number(j.persen_pinjaman_maks) });

/**
 * Semua parameter (yang belum diisi bernilai null) dan persentase per jenis barang.
 * @returns {Promise<{ parameter: object[], jenis_barang: object[],
 *   rentang_persen: { min: number, maks: number, desimal: number } }>}
 */
export async function daftarParameter() {
  const [baris, jenis] = await Promise.all([
    prisma.parameterGadai.findMany({ select: PILIH }),
    prisma.jenisBarang.findMany({ orderBy: { id: 'asc' }, select: PILIH_JENIS }),
  ]);
  const perKunci = Object.fromEntries(baris.map((b) => [b.kunci, b]));
  return {
    parameter: Object.keys(PARAMETER).map((k) => keJson(k, perKunci[k])),
    jenis_barang: jenis.map(keJsonJenis),
    rentang_persen: RENTANG_PERSEN,
  };
}

/** Jejak audit di dalam transaksi `tx`. Parameter berkunci teks, jadi entitas_id-nya 0. */
const audit = (tx, pelaku, entitas, entitas_id, lama, baru) =>
  tx.jejakAudit.create({
    data: {
      entitas,
      entitas_id,
      aksi: 'ubah',
      nilai_lama: lama && JSON.stringify(lama),
      nilai_baru: JSON.stringify(baru),
      pelaku_id: pelaku.id,
      ip: pelaku.ip,
    },
  });

/** Grade lebih baik tidak boleh berfaktor lebih kecil: A ≥ B ≥ C (BR-31). */
function cekUrutanGrade(semua) {
  const [a, b, c] = ['a', 'b', 'c'].map((g) => semua[`faktor_grade_${g}`]);
  if (a < b || b < c) {
    throw AppError.badRequest('Data yang dikirim belum sesuai.', [
      { field: 'nilai', message: 'Faktor grade harus urut: A paling besar, lalu B, lalu C.' },
    ]);
  }
}

/**
 * Mengubah satu parameter + jejak audit. Nilai yang sama tidak disimpan ulang.
 * @param {string} kunci salah satu kunci PARAMETER
 * @param {number} nilai sudah lolos rentang Joi
 * @param {{ id: number, ip: string }} pelaku
 * @throws {AppError} 400 urutan faktor grade terbalik
 */
export function ubahParameter(kunci, nilai, pelaku) {
  return prisma.$transaction(async (tx) => {
    // Baris dikunci: dua pengurus mengubah bersamaan diproses bergantian, jadi nilai_lama di
    // jejak audit dan urutan grade selalu memakai nilai terbaru.
    const baris = await tx.$queryRaw`SELECT kunci, nilai FROM ParameterGadai WITH (UPDLOCK)`;
    const semua = Object.fromEntries(baris.map((b) => [b.kunci, Number(b.nilai)]));
    const lama = semua[kunci];

    if (lama !== nilai) {
      if (kunci.startsWith('faktor_grade_')) cekUrutanGrade({ ...semua, [kunci]: nilai });
      const data = { nilai: String(nilai), diubah_oleh: pelaku.id, diubah_pada: new Date() };
      await tx.parameterGadai.upsert({
        where: { kunci },
        update: data,
        create: { kunci, ...data },
      });
      await audit(tx, pelaku, 'ParameterGadai', 0, lama === undefined ? null : { [kunci]: lama }, {
        [kunci]: nilai,
      });
    }
    return keJson(kunci, await tx.parameterGadai.findUnique({ where: { kunci }, select: PILIH }));
  });
}

/**
 * Mengubah persentase pinjaman maksimal satu jenis barang + jejak audit.
 * @param {number} id
 * @param {number} persen dalam persen (80 = 80%)
 * @param {{ id: number, ip: string }} pelaku
 * @throws {AppError} 404 jenis barang tidak ada
 */
export function ubahPersen(id, persen, pelaku) {
  return prisma.$transaction(async (tx) => {
    const [ada] =
      await tx.$queryRaw`SELECT persen_pinjaman_maks AS persen FROM JenisBarang WITH (UPDLOCK, ROWLOCK) WHERE id = ${id}`;
    if (!ada) throw AppError.notFound('Jenis barang tidak ditemukan.');
    const lama = Number(ada.persen);

    const jenis = await tx.jenisBarang.update({
      where: { id },
      data: { persen_pinjaman_maks: persen },
      select: PILIH_JENIS,
    });
    if (lama !== persen) {
      await audit(
        tx,
        pelaku,
        'JenisBarang',
        id,
        { persen_pinjaman_maks: lama },
        { persen_pinjaman_maks: persen },
      );
    }
    return keJsonJenis(jenis);
  });
}
