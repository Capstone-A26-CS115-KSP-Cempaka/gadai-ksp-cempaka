import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { loginBody, ubahKataSandiBody } from './auth.validation.js';
import { postLogin, getSaya, patchKataSandi } from './auth.controller.js';

/**
 * Modul: auth
<<<<<<< HEAD
 * Penanggung jawab: Atfal
 *   POST  /api/v1/auth/login       (publik) { username, password } -> { token, peran, status_akun }
 *   GET   /api/v1/auth/saya        (semua peran terautentikasi)
 *   PATCH /api/v1/auth/kata-sandi  (semua peran terautentikasi)
=======
 * Penanggung jawab (Project Plan): Atfal
 *
 * Endpoint menurut DRAF kontrak API (PRD v2.3):
 *   POST /api/v1/auth/login  (semua) {username,password} -> {token,peran,status_akun}
 *
 * Pola file di folder ini:
 *   auth.routes.js      -> daftar alamat + middleware (requireAuth, requireRole, validate)
 *   auth.validation.js  -> skema Joi untuk body/params/query
 *   auth.controller.js  -> membaca req, memanggil service, mengirim res
 *   auth.service.js     -> logika bisnis + akses database (Prisma)
 * Lihat modul "health" sebagai contoh lengkap.
>>>>>>> 4a9d564e62c566d338f4a4e6f0a8ac43091e8d14
 */
const router = Router();

router.post('/login', validate({ body: loginBody }), postLogin);
router.get('/saya', requireAuth, getSaya);
router.patch('/kata-sandi', requireAuth, validate({ body: ubahKataSandiBody }), patchKataSandi);

export default router;
