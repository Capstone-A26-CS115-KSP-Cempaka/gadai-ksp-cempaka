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

/** Galat Prisma yang dikenal → galat seragam. */
function terjemahkan(err) {
  if (err.code === 'P2002')
    return AppError.conflict('Rekening dengan bank dan nomor ini sudah terdaftar.');
  if (err.code === 'P2025') return AppError.notFound('Rekening tidak ditemukan.');
  return err;
}

/** Tambah rekening. @throws {AppError} 409 bank + nomor sudah ada */
export function buatRekening(data) {
  return prisma.rekeningKoperasi.create({ data, select: PILIH }).catch((e) => {
    throw terjemahkan(e);
  });
}

/** Ubah sebagian kolom, termasuk aktif/nonaktif. @throws {AppError} 404, 409 bank + nomor sudah ada */
export function ubahRekening(id, data) {
  return prisma.rekeningKoperasi
    .update({ where: { id }, data: { ...data, diubah_pada: new Date() }, select: PILIH })
    .catch((e) => {
      throw terjemahkan(e);
    });
}

/** Hapus hanya bila belum dipakai bukti transfer. @throws {AppError} 404, 409 sudah dipakai */
export function hapusRekening(id) {
  return prisma.$transaction(async (tx) => {
    const ada = await tx.rekeningKoperasi.findUnique({ where: { id }, select: { id: true } });
    if (!ada) throw AppError.notFound('Rekening tidak ditemukan.');
    if (await tx.buktiPembayaran.count({ where: { rekening_tujuan_id: id } })) {
      throw AppError.conflict('Rekening sudah dipakai, nonaktifkan saja.');
    }
    await tx.rekeningKoperasi.delete({ where: { id } });
    return { id };
  });
}
