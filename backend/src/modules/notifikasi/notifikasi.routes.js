import { Router } from 'express';

/**
 * Modul: notifikasi
 * Penanggung jawab (Project Plan): Hafizh
 *
 * Endpoint menurut DRAF kontrak API (Dokumen Kebutuhan v1.9 bagian 10.3):
 *   GET /api/v1/notifikasi  (semua)
 *
 * Pola file di folder ini:
 *   notifikasi.routes.js      -> daftar alamat + middleware (requireAuth, requireRole, validate)
 *   notifikasi.validation.js  -> skema Joi untuk body/params/query
 *   notifikasi.controller.js  -> membaca req, memanggil service, mengirim res
 *   notifikasi.service.js     -> logika bisnis + akses database (Prisma)
 * Lihat modul "health" sebagai contoh lengkap.
 */
const router = Router();

export default router;
