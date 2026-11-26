import { prisma } from '../../lib/prisma.js';
import { daftarPemantauan, PENANDA } from '../pemantauan/pemantauan.service.js';
import { tandaiKedaluwarsa } from '../pengajuan/pengajuan.kedaluwarsa.js';
import { saringanDaftar } from '../pengajuan/pengajuan.pengurus.js';

/**
 * Peringatan di beranda Pengurus: hal yang perlu ditindaklanjuti (FR-20).
 * Modul: ringkasan · Penanggung jawab: Hafizh (kartu dasbor FR-22 milik Atfal)
 *
 * Syaratnya diambil dari halaman tujuan (saringanDaftar, daftarPemantauan), bukan ditulis ulang,
 * supaya angka kartu selalu sama dengan jumlah baris di halaman itu.
 */

/**
 * @returns {Promise<{ pendaftaran_baru: number, pengajuan_baru: number, menunggu_kedatangan: number,
 *   akan_kedaluwarsa: number, berisiko: { siap_lelang: number, mendekati_lelang: number,
 *   menunggak: number, mendekati_jatuh_tempo: number } }>}
 */
export async function peringatan() {
  // Sama seperti daftar pengajuan: yang lewat batas ditandai dulu supaya tidak ikut terhitung.
  await tandaiKedaluwarsa();
  const jumlahPengajuan = (status) =>
    prisma.pengajuanGadai.count({ where: saringanDaftar(status) });

  const [pendaftaran, pengajuan, kedatangan, segera, pemantauan] = await Promise.all([
    prisma.anggota.count({ where: { status_akun: 'menunggu' } }),
    jumlahPengajuan('diajukan'),
    jumlahPengajuan('diterima'),
    jumlahPengajuan('akan_kedaluwarsa'),
    daftarPemantauan({}),
  ]);
  return {
    pendaftaran_baru: pendaftaran,
    pengajuan_baru: pengajuan,
    menunggu_kedatangan: kedatangan,
    akan_kedaluwarsa: segera,
    berisiko: Object.fromEntries(PENANDA.map((p) => [p, pemantauan.ringkasan[p]])),
  };
}

/** GET /api/v1/ringkasan (pengurus, pemilik) */
export async function getRingkasan(_req, res, next) {
  try {
    res.json({ data: { peringatan: await peringatan() } });
  } catch (err) {
    next(err);
  }
}
