import { Router } from 'express';

/**
 * Modul: rekening-koperasi
 * Penanggung jawab (Project Plan): Daniel
 *
 * Endpoint menurut DRAF kontrak API (Dokumen Kebutuhan v1.9 bagian 10.3):
 *   GET /api/v1/rekening-koperasi  (semua)
 *   POST|PUT|DELETE /api/v1/rekening-koperasi/:id  (pengurus)
 *
 * Pola file di folder ini:
 *   rekening-koperasi.routes.js      -> daftar alamat + middleware (requireAuth, requireRole, validate)
 *   rekening-koperasi.validation.js  -> skema Joi untuk body/params/query
 *   rekening-koperasi.controller.js  -> membaca req, memanggil service, mengirim res
 *   rekening-koperasi.service.js     -> logika bisnis + akses database (Prisma)
 * Lihat modul "health" sebagai contoh lengkap.
 */
const router = Router();

export default router;
