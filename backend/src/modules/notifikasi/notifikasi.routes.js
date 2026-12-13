import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { daftarQuery, idParams } from './notifikasi.validation.js';
import { getDaftar, getJumlah, patchDibaca, patchSemuaDibaca } from './notifikasi.controller.js';

/**
 * Modul: notifikasi
 * Penanggung jawab (Project Plan): Hafizh
 *
 * Endpoint (PRD v2.3 bagian 9.3), semua hanya untuk notifikasi milik akun yang masuk:
 *   GET   /api/v1/notifikasi             (semua) ?tab=semua|pengajuan|gadai|pendaftaran&page&limit
 *         -> { data, belum_dibaca, meta: { page, limit, total, total_halaman } } (20 per halaman)
 *   GET   /api/v1/notifikasi/jumlah      (semua) { belum_dibaca } untuk lencana lonceng
 *   PATCH /api/v1/notifikasi/dibaca      (semua) tandai semua dibaca (Figma A05)
 *   PATCH /api/v1/notifikasi/:id/dibaca  (semua) milik orang lain 404
 *
 * Membuat notifikasi dari modul lain: lihat kirimNotifikasi di notifikasi.service.js.
 */
const router = Router();

router.use(requireAuth);
router.get('/', validate({ query: daftarQuery }), getDaftar);
router.get('/jumlah', getJumlah);
router.patch('/dibaca', patchSemuaDibaca);
router.patch('/:id/dibaca', validate({ params: idParams }), patchDibaca);

export default router;
