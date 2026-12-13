import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { loginBody, ubahKataSandiBody } from './auth.validation.js';
import { postLogin, getSaya, patchKataSandi } from './auth.controller.js';

/**
 * Modul: auth
 * Penanggung jawab: Atfal
 *   POST  /api/v1/auth/login       (publik) { username, password } -> { token, peran, status_akun }
 *   GET   /api/v1/auth/saya        (semua peran terautentikasi)
 *   PATCH /api/v1/auth/kata-sandi  (semua peran terautentikasi)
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
router.patch('/kata-sandi', requireAuth, validate({ body: ubahKataSandiBody }), patchKataSandi);

export default router;
