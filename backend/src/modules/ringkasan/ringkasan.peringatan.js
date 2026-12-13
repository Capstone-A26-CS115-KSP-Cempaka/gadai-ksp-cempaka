import { prisma } from '../../lib/prisma.js';
import { daftarPemantauan, PENANDA } from '../pemantauan/pemantauan.service.js';
import { tutupKedaluwarsa } from '../eskalasi/eskalasi.service.js';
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

/**
 * Angka badge di menu samping Pengurus: hanya hitungan, tanpa memuat baris datanya.
 * Pengajuan berstatus Diajukan tidak bisa kedaluwarsa, jadi tidak perlu tandaiKedaluwarsa.
 * @returns {Promise<{ pendaftaran: number, pengajuan: number, eskalasi: number }>}
 */
export async function lencana() {
  await tutupKedaluwarsa();
  const [pendaftaran, pengajuan, eskalasi] = await Promise.all([
    prisma.anggota.count({ where: { status_akun: 'menunggu' } }),
    prisma.pengajuanGadai.count({ where: saringanDaftar('diajukan') }),
    // Sesi yang belum dibalas pengurus.
    prisma.eskalasi.count({ where: { status: 'menunggu' } }),
  ]);
  return { pendaftaran, pengajuan, eskalasi };
}

/** GET /api/v1/ringkasan/lencana (pengurus) */
export async function getLencana(_req, res, next) {
  try {
    res.json({ data: await lencana() });
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/ringkasan (pengurus, pemilik) */
export async function getRingkasan(_req, res, next) {
  try {
    res.json({ data: { peringatan: await peringatan() } });
  } catch (err) {
    next(err);
  }
}
