import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { getDaftar } from './pemantauan.controller.js';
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
 */
const router = Router();

router.get(
  '/',
  requireAuth,
  requireRole('pengurus', 'pemilik'),
  validate({ query: daftarQuery }),
  getDaftar,
);

export default router;
