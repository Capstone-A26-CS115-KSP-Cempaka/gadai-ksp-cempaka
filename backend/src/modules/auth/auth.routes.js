import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { loginBody, pinBody, ubahKataSandiBody } from './auth.validation.js';
import { postLogin, getSaya, patchKataSandi, postLihatNik } from './auth.controller.js';

/**
 * Modul: auth
 * Penanggung jawab: Atfal
 *   POST  /api/v1/auth/login       (publik) { username, password } -> { token, peran, status_akun }
 *   GET   /api/v1/auth/saya        (semua peran terautentikasi)
 *   PATCH /api/v1/auth/kata-sandi  (semua peran terautentikasi)
 *   POST  /api/v1/auth/saya/nik    (anggota) { pin } -> { data: { nik } }, 3x salah = kunci 15 menit
 */
const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 menit
  limit: 20,
  // Hanya login gagal yang dihitung, agar keluar-masuk berulang & akun lain di jaringan yang sama tidak ikut terblokir.
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === 'test',
  message: {
    error: {
      code: 'TERLALU_BANYAK',
      message: 'Terlalu banyak percobaan masuk dari perangkat ini. Coba lagi dalam 15 menit.',
    },
  },
});

router.post('/login', loginLimiter, validate({ body: loginBody }), postLogin);
router.get('/saya', requireAuth, getSaya);
router.post(
  '/saya/nik',
  requireAuth,
  requireRole('anggota'),
  validate({ body: pinBody }),
  postLihatNik,
);
router.patch('/kata-sandi', requireAuth, validate({ body: ubahKataSandiBody }), patchKataSandi);

export default router;
