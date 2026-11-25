import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { getDaftar, putParameter, putPersen } from './parameter.controller.js';
import { idParams, kunciParams, nilaiBody, persenBody } from './parameter.validation.js';

/**
 * Modul: parameter · Penanggung jawab: Hafizh · FR-05
 *   GET /api/v1/parameter                      (pengurus, pemilik)
 *   PUT /api/v1/parameter/:kunci               (pengurus) { nilai }
 *   PUT /api/v1/parameter/persen-pinjaman/:id  (pengurus) { persen } satu jenis barang
 */
const router = Router();

router.use(requireAuth);

// Rentang nilai berbeda per parameter, jadi params divalidasi lebih dulu.
const bodySesuai = (req, res, next) =>
  validate({ body: nilaiBody[req.validated.params.kunci] })(req, res, next);

router.get('/', requireRole('pengurus', 'pemilik'), getDaftar);
router.put(
  '/persen-pinjaman/:id',
  requireRole('pengurus'),
  validate({ params: idParams, body: persenBody }),
  putPersen,
);
router.put(
  '/:kunci',
  requireRole('pengurus'),
  validate({ params: kunciParams }),
  bodySesuai,
  putParameter,
);

export default router;
