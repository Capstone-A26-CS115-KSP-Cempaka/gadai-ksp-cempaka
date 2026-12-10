import { Router } from 'express';
import Joi from 'joi';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { daftarJejakAudit } from './jejak-audit.service.js';

/**
 * Modul: jejak-audit · Penanggung jawab: Daniel · FR-31
 *   GET /api/v1/jejak-audit?pelaku_id&aksi&dari&sampai&halaman  (pengurus, pemilik; semua pengguna)
 *   -> { data: { login_terakhir, total, halaman, per_halaman, pengguna, aksi_tersedia,
 *        aktivitas: [{ id, waktu, kode_aksi, aksi, objek, pelaku, nilai_lama, nilai_baru }] } }
 */
const router = Router();

const tanggal = Joi.string()
  .pattern(/^\d{4}-\d{2}-\d{2}$/)
  .messages({ '*': 'Tanggal harus berformat YYYY-MM-DD.' });

export const daftarQuery = Joi.object({
  pelaku_id: Joi.number().integer().positive(),
  aksi: Joi.string().max(30),
  dari: tanggal,
  sampai: tanggal,
  halaman: Joi.number().integer().min(1).max(10000).default(1),
});

router.get(
  '/',
  requireAuth,
  requireRole('pengurus', 'pemilik'),
  validate({ query: daftarQuery }),
  async (req, res, next) => {
    try {
      res.json({ data: await daftarJejakAudit(req.user.id, req.validated.query) });
    } catch (err) {
      next(err);
    }
  },
);

export default router;
