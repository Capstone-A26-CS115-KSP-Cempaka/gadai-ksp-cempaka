import { prisma } from '../../lib/prisma.js';
import { kirimNotifikasi } from '../notifikasi/notifikasi.service.js';

/**
 * Pengajuan Diterima yang lewat batas kedatangan → Kedaluwarsa + notifikasi (BR-13).
 * Penanggung jawab: Daniel.
 *
 * Dipanggil sebelum pengajuan dibaca (daftar, detail, kuota, peninjauan), jadi tidak perlu cron.
 * shortcut: pengajuan yang tidak pernah dibuka siapa pun tetap Diterima di basis data;
 * ganti jadwal harian bila kelak ada laporan yang membaca tabel langsung.
 *
 * @param {object} where saringan tambahan, mis. { anggota_id } atau { kode }
 */
export async function tandaiKedaluwarsa(where = {}) {
  const basi = await prisma.pengajuanGadai.findMany({
    where: { ...where, status: 'diterima', batas_kedatangan: { lt: new Date() } },
    select: { kode: true },
  });
  for (const { kode } of basi) {
    // Syarat status di WHERE: dua permintaan bersamaan → hanya satu yang mengubah & mengirim notifikasi.
    const { count } = await prisma.pengajuanGadai.updateMany({
      where: { kode, status: 'diterima' },
      data: { status: 'kedaluwarsa' },
    });
    if (count === 1) await kirimNotifikasi('pengajuan_kedaluwarsa', kode);
  }
}
