import { Router } from 'express';

/**
 * Modul: pemantauan
 * Penanggung jawab (Project Plan): Daniel
 *
 * Endpoint menurut DRAF kontrak API (Dokumen Kebutuhan v1.9 bagian 10.3):
 *   GET /api/v1/pemantauan?penanda=menunggak  (pengurus, pemilik) + prediksi dari layanan AI/DS
 *
 * Pola file di folder ini:
 *   pemantauan.routes.js      -> daftar alamat + middleware (requireAuth, requireRole, validate)
 *   pemantauan.validation.js  -> skema Joi untuk body/params/query
 *   pemantauan.controller.js  -> membaca req, memanggil service, mengirim res
 *   pemantauan.service.js     -> logika bisnis + akses database (Prisma)
 * Lihat modul "health" sebagai contoh lengkap.
 */
const router = Router();

export default router;
