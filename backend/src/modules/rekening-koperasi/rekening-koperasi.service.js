import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';

/**
 * Rekening tujuan transfer milik koperasi (FR-50, BR-27).
 * Penanggung jawab: Daniel (tambah, ubah, hapus) & Hafizh (daftar, dipakai formulir bukti transfer).
 */

/**
 * Daftar rekening; anggota hanya melihat yang aktif.
 * @param {string} peran peran dari token
 */
export function daftarRekening(peran) {
  return prisma.rekeningKoperasi.findMany({
    where: peran === 'anggota' ? { aktif: true } : {},
    orderBy: { id: 'asc' },
    select: { id: true, nama_bank: true, nomor_rekening: true, atas_nama: true, aktif: true },
  });
}

const PILIH = { id: true, nama_bank: true, nomor_rekening: true, atas_nama: true, aktif: true };
const IDENTITAS = ['nama_bank', 'nomor_rekening', 'atas_nama'];

/** Galat Prisma yang dikenal → galat seragam. */
function terjemahkan(err) {
  if (err.code === 'P2002') {
    return AppError.conflict('Rekening dengan bank dan nomor ini sudah terdaftar.');
  }
  return err;
}

/** Jejak audit FR-50 di dalam transaksi `tx`. @param {{ id: number, ip: string }} pelaku */
const audit = (tx, pelaku, entitas_id, aksi, lama, baru) =>
  tx.jejakAudit.create({
    data: {
      entitas: 'RekeningKoperasi',
      entitas_id,
      aksi,
      nilai_lama: lama ? JSON.stringify(lama) : null,
      nilai_baru: baru ? JSON.stringify(baru) : null,
      pelaku_id: pelaku.id,
      ip: pelaku.ip,
    },
  });

/**
 * BR-27: minimal satu rekening aktif. Baris aktif dikunci sampai transaksi selesai, jadi dua
 * pengurus yang menonaktifkan dua rekening terakhir bersamaan tidak bisa sama-sama lolos.
 */
async function pastikanAdaAktifLain(tx, id) {
  const aktif =
    await tx.$queryRaw`SELECT id FROM RekeningKoperasi WITH (UPDLOCK, HOLDLOCK) WHERE aktif = 1`;
  if (!aktif.some((r) => r.id !== id)) {
    throw AppError.conflict(
      'Minimal satu rekening harus aktif supaya anggota bisa membayar via transfer.',
    );
  }
}

async function rekeningAda(tx, id) {
  const r = await tx.rekeningKoperasi.findUnique({ where: { id }, select: PILIH });
  if (!r) throw AppError.notFound('Rekening tidak ditemukan.');
  return r;
}

const dipakai = (tx, id) => tx.buktiPembayaran.count({ where: { rekening_tujuan_id: id } });

/** Tambah rekening + jejak audit. @throws {AppError} 409 bank + nomor sudah ada */
export function buatRekening(data, pelaku) {
  return prisma
    .$transaction(async (tx) => {
      const r = await tx.rekeningKoperasi.create({ data, select: PILIH });
      await audit(tx, pelaku, r.id, 'tambah', null, r);
      return r;
    })
    .catch((e) => {
      throw terjemahkan(e);
    });
}

/**
 * Ubah sebagian kolom, termasuk aktif/nonaktif, + jejak audit.
 * Rekening yang sudah dipakai bukti hanya boleh diubah status aktifnya: riwayat bukti
 * menampilkan rekening ini, jadi nomor lama harus tetap sama.
 * @throws {AppError} 404; 409 bank + nomor ganda, sudah dipakai, atau rekening aktif terakhir
 */
export function ubahRekening(id, data, pelaku) {
  return prisma
    .$transaction(async (tx) => {
      const lama = await rekeningAda(tx, id);
      const berubah = Object.keys(data).filter((k) => data[k] !== lama[k]);
      if (!berubah.length) return lama;
      if (berubah.some((k) => IDENTITAS.includes(k)) && (await dipakai(tx, id))) {
        throw AppError.conflict(
          'Rekening sudah dipakai bukti transfer, hanya status aktif yang bisa diubah. Tambah rekening baru untuk nomor lain.',
        );
      }
      if (lama.aktif && data.aktif === false) await pastikanAdaAktifLain(tx, id);
      const ubah = Object.fromEntries(berubah.map((k) => [k, data[k]]));
      const r = await tx.rekeningKoperasi.update({
        where: { id },
        data: { ...ubah, diubah_pada: new Date() },
        select: PILIH,
      });
      await audit(
        tx,
        pelaku,
        id,
        'ubah',
        Object.fromEntries(berubah.map((k) => [k, lama[k]])),
        ubah,
      );
      return r;
    })
    .catch((e) => {
      throw terjemahkan(e);
    });
}

/**
 * Hapus hanya bila belum dipakai bukti dan bukan rekening aktif terakhir, + jejak audit.
 * @throws {AppError} 404, 409 sudah dipakai / rekening aktif terakhir
 */
export function hapusRekening(id, pelaku) {
  return prisma.$transaction(async (tx) => {
    const lama = await rekeningAda(tx, id);
    if (await dipakai(tx, id)) throw AppError.conflict('Rekening sudah dipakai, nonaktifkan saja.');
    if (lama.aktif) await pastikanAdaAktifLain(tx, id);
    await tx.rekeningKoperasi.delete({ where: { id } });
    await audit(tx, pelaku, id, 'hapus', lama, null);
    return { id };
  });
}
