import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { aktivitasSaya } from './jejak-audit.service.js';

/**
 * Modul: jejak-audit · Penanggung jawab: Daniel · FR-31
 *   GET /api/v1/jejak-audit  (pengurus, pemilik; hanya aktivitas akun sendiri) -> { data: { login_terakhir, aktivitas: [{ id, waktu, aksi, objek }] } }
 * Tanpa parameter, jadi tidak ada validasi Joi.
 */
const router = Router();

router.get('/', requireAuth, requireRole('pengurus', 'pemilik'), async (req, res, next) => {
  try {
    res.json({ data: await aktivitasSaya(req.user.id) });
  } catch (err) {
    next(err);
  }
});

export default router;
