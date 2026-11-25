import { prisma } from '../../lib/prisma.js';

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
