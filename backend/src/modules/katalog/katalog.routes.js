import { Router } from 'express';

/**
 * Modul: katalog
 * Penanggung jawab (Project Plan): Hafizh
 *
 * Endpoint menurut DRAF kontrak API (Dokumen Kebutuhan v1.9 bagian 10.3):
 *   GET /api/v1/katalog/jenis-barang  (semua)
 *   GET /api/v1/katalog/estimasi  (semua)
 *   POST|PUT|DELETE /api/v1/katalog/model  (pengurus)
 *
 * Pola file di folder ini:
 *   katalog.routes.js      -> daftar alamat + middleware (requireAuth, requireRole, validate)
 *   katalog.validation.js  -> skema Joi untuk body/params/query
 *   katalog.controller.js  -> membaca req, memanggil service, mengirim res
 *   katalog.service.js     -> logika bisnis + akses database (Prisma)
 * Lihat modul "health" sebagai contoh lengkap.
 */
const router = Router();

export default router;
