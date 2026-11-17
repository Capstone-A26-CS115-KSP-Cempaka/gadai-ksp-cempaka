import { Router } from 'express';

/**
 * Modul: auth
 * Penanggung jawab (Project Plan): Atfal
 *
 * Endpoint menurut DRAF kontrak API (Dokumen Kebutuhan v1.9 bagian 10.3):
 *   POST /api/v1/auth/login  (semua) {username,password} -> {token,peran,status_akun}
 *
 * Pola file di folder ini:
 *   auth.routes.js      -> daftar alamat + middleware (requireAuth, requireRole, validate)
 *   auth.validation.js  -> skema Joi untuk body/params/query
 *   auth.controller.js  -> membaca req, memanggil service, mengirim res
 *   auth.service.js     -> logika bisnis + akses database (Prisma)
 * Lihat modul "health" sebagai contoh lengkap.
 */
const router = Router();

export default router;
