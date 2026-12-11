import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { idParams } from './berkas.validation.js';
import { getBerkasById } from './berkas.controller.js';

/**
 * Modul: berkas · Penanggung jawab: Atfal · FR-42, FR-43
 *   GET /api/v1/berkas/:id  (khusus Pengurus; Anggota dan Pemilik ditolak 403)
 */
const router = Router();

router.use(requireAuth, requireRole('pengurus'));
router.get('/:id', validate({ params: idParams }), getBerkasById);

export default router;
