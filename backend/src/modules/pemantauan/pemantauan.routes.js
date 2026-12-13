import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { kodeParams } from '../transaksi/transaksi.validation.js';
import { getDaftar, getKontak, getLelang } from './pemantauan.controller.js';
import { daftarQuery, lelangQuery } from './pemantauan.service.js';

/**
 * Modul: pemantauan
 * Penanggung jawab (Project Plan): Daniel
 *
 * Sudah dibuat:
 *   GET /api/v1/pemantauan?penanda=menunggak&risiko=tinggi&cari=  (pengurus, pemilik)
 *     -> { ringkasan: { siap_lelang, mendekati_lelang, menunggak, mendekati_jatuh_tempo, total_aktif,
 *          risiko: { tinggi, sedang, rendah, belum_ada } }, data }
 *     data[].prediksi (FR-19): { label_risiko, probabilitas_menunggak, alasan, jatuh_tempo_target,
 *          diperbarui_pada } atau null.
 *   GET /api/v1/pemantauan/lelang?status=dilelang|terjual&cari=&jenis_barang_id=&page=&limit=
 *       (pengurus; tab "Lelang")
 *     -> { data: [{ kode, status, nama_barang, anggota, pinjaman, tanggal_masuk_lelang, kewajiban,
 *          tanggal_lelang, hasil_lelang }], meta: { page, limit, total, total_halaman,
 *          jumlah: { dilelang, terjual } } }  dilelang: paling lama menunggu dulu; terjual: terbaru dulu
 *   GET /api/v1/pemantauan/:kode/kontak  (pengurus saja; pop up "Hubungi" anggota)
 *     -> { data: { kode, anggota: { id, kode_anggota, nama, nomor_telepon, alamat } } }
 */
const router = Router();

router.get(
  '/',
  requireAuth,
  requireRole('pengurus', 'pemilik'),
  validate({ query: daftarQuery }),
  getDaftar,
);

// Gadai yang dilelang & terjual (tab "Lelang"). Didaftarkan sebelum /:kode/... supaya tidak bentrok.
router.get(
  '/lelang',
  requireAuth,
  requireRole('pengurus'),
  validate({ query: lelangQuery }),
  getLelang,
);

// Alamat & nomor HP: pemilik tidak boleh melihat (PRD 2.1), jadi hanya pengurus.
router.get(
  '/:kode/kontak',
  requireAuth,
  requireRole('pengurus'),
  validate({ params: kodeParams }),
  getKontak,
);

export default router;
