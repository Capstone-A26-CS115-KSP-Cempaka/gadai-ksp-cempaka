import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { kodeParams } from '../transaksi/transaksi.validation.js';
import { getDaftar, getKontak } from './pemantauan.controller.js';
import { daftarQuery } from './pemantauan.service.js';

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

// Alamat & nomor HP: pemilik tidak boleh melihat (PRD 2.1), jadi hanya pengurus.
router.get(
  '/:kode/kontak',
  requireAuth,
  requireRole('pengurus'),
  validate({ params: kodeParams }),
  getKontak,
);

export default router;
