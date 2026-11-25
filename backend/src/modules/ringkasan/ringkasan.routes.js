import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { AppError } from '../../utils/AppError.js';
import { getRingkasan, getTransaksiPemantauan } from './ringkasan.controller.js';

const router = Router();

router.use(requireAuth);

// Endpoint baca saja untuk Pemilik & Pengurus
router.get('/', requireRole('pemilik', 'pengurus'), getRingkasan);
router.get('/transaksi-pemantauan', requireRole('pemilik', 'pengurus'), getTransaksiPemantauan);

// Tolak semua permintaan ubah data dari Pemilik dengan 403 Forbidden
router.use((req, _res, next) => {
  if (req.user?.peran === 'pemilik' || req.method !== 'GET') {
    return next(AppError.forbidden('Peran Pemilik hanya memiliki akses baca (read-only).'));
  }
  return next();
});

export default router;