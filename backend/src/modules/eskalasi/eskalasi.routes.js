import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { getDaftar, patchStatus } from './eskalasi.controller.js';
import { daftarQuery, idParams, statusBody } from './eskalasi.validation.js';

/**
 * Modul: eskalasi · Penanggung jawab: Hafizh · FR-29
 *   GET   /api/v1/eskalasi?status=baru|ditindaklanjuti  (pengurus)
 *   PATCH /api/v1/eskalasi/:id  (pengurus) { status: 'ditindaklanjuti' }; 409 bila sudah
 */
const router = Router();

router.use(requireAuth, requireRole('pengurus'));

router.get('/', validate({ query: daftarQuery }), getDaftar);
router.patch('/:id', validate({ params: idParams, body: statusBody }), patchStatus);

export default router;
