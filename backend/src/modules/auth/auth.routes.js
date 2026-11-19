import { Router } from 'express';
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

router.post('/login', validate({ body: loginBody }), postLogin);
router.get('/saya', requireAuth, getSaya);
router.patch('/kata-sandi', requireAuth, validate({ body: ubahKataSandiBody }), patchKataSandi);

export default router;
