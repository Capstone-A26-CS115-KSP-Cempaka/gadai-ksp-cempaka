import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { idParams } from './notifikasi.validation.js';
import { getDaftar, patchDibaca, patchSemuaDibaca } from './notifikasi.controller.js';

/**
 * Modul: notifikasi
 * Penanggung jawab (Project Plan): Hafizh
 *
 * Endpoint (PRD v2.3 bagian 9.3), semua hanya untuk notifikasi milik akun yang masuk:
 *   GET   /api/v1/notifikasi             (semua) daftar + jumlah belum dibaca
 *   PATCH /api/v1/notifikasi/dibaca      (semua) tandai semua dibaca (Figma A05)
 *   PATCH /api/v1/notifikasi/:id/dibaca  (semua) milik orang lain 404
 *
 * Membuat notifikasi dari modul lain: lihat kirimNotifikasi di notifikasi.service.js.
 */
const router = Router();

router.use(requireAuth);
router.get('/', getDaftar);
router.patch('/dibaca', patchSemuaDibaca);
router.patch('/:id/dibaca', validate({ params: idParams }), patchDibaca);

export default router;
