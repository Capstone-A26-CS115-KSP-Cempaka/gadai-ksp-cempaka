import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.js';
import { getDaftar } from './rekening-koperasi.controller.js';

/**
 * Modul: rekening-koperasi
 * Penanggung jawab (Project Plan): Daniel; Hafizh (GET daftar)
 *
 * Endpoint menurut DRAF kontrak API (PRD v2.3):
 *   GET /api/v1/rekening-koperasi  (semua; anggota: aktif saja) sudah dibuat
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

router.get('/', requireAuth, getDaftar);

export default router;
