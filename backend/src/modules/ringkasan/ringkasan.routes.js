import { Router } from 'express';

/**
 * Modul: ringkasan
 * Penanggung jawab (Project Plan): Atfal
 *
 * Endpoint menurut DRAF kontrak API (Dokumen Kebutuhan v1.9 bagian 10.3):
 *   Dasbor ringkasan Pemilik, rekap bulanan, ekspor, jejak audit (lihat Dokumen Kebutuhan)
 *
 * Pola file di folder ini:
 *   ringkasan.routes.js      -> daftar alamat + middleware (requireAuth, requireRole, validate)
 *   ringkasan.validation.js  -> skema Joi untuk body/params/query
 *   ringkasan.controller.js  -> membaca req, memanggil service, mengirim res
 *   ringkasan.service.js     -> logika bisnis + akses database (Prisma)
 * Lihat modul "health" sebagai contoh lengkap.
 */
const router = Router();

export default router;
