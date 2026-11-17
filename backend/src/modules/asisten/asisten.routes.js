import { Router } from 'express';

/**
 * Modul: asisten
 * Penanggung jawab (Project Plan): Hafizh
 *
 * Endpoint menurut DRAF kontrak API (Dokumen Kebutuhan v1.9 bagian 10.3):
 *   POST /api/v1/asisten/chat  (anggota aktif) -> diteruskan ke layanan ai-service/
 *
 * Pola file di folder ini:
 *   asisten.routes.js      -> daftar alamat + middleware (requireAuth, requireRole, validate)
 *   asisten.validation.js  -> skema Joi untuk body/params/query
 *   asisten.controller.js  -> membaca req, memanggil service, mengirim res
 *   asisten.service.js     -> logika bisnis + akses database (Prisma)
 * Lihat modul "health" sebagai contoh lengkap.
 */
const router = Router();

export default router;
