import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { getDaftar, getDetail, patchStatus, postPesan } from './eskalasi.controller.js';
import { daftarQuery, idParams, pesanBody, statusBody } from './eskalasi.validation.js';

/**
 * Modul: eskalasi ("Pesan Anggota") · Penanggung jawab: Hafizh (sesi obrolan: Daniel) · FR-29
 *   GET   /api/v1/eskalasi?status=terbuka|selesai  (pengurus) daftar sesi + pesan terakhir;
 *         dengan ?page= → 20 per halaman + meta { page, limit, total, total_halaman }
 *   GET   /api/v1/eskalasi/:id                      (pengurus) sesi + semua pesan
 *   POST  /api/v1/eskalasi/:id/pesan  { isi }       (pengurus) balas; 409 bila sesi sudah tertutup
 *   PATCH /api/v1/eskalasi/:id  { status: 'selesai' } (pengurus) tandai terjawab; 409 bila sudah tertutup
 */
const router = Router();

router.use(requireAuth, requireRole('pengurus'));

router.get('/', validate({ query: daftarQuery }), getDaftar);
router.get('/:id', validate({ params: idParams }), getDetail);
router.post('/:id/pesan', validate({ params: idParams, body: pesanBody }), postPesan);
router.patch('/:id', validate({ params: idParams, body: statusBody }), patchStatus);

export default router;
