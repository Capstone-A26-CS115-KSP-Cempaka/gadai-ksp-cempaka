import { Router } from 'express';

/**
 * Modul: pengajuan
 * Penanggung jawab (Project Plan): Hafizh (buat, batal) & Daniel (review, peninjauan)
 *
 * Endpoint menurut DRAF kontrak API (Dokumen Kebutuhan v1.9 bagian 10.3):
 *   POST  /api/v1/pengajuan  (anggota aktif, multipart)
 *   PATCH /api/v1/pengajuan/:kode/batal  (anggota)
 *   PATCH /api/v1/pengajuan/:kode/review  (pengurus)
 *   POST  /api/v1/pengajuan/:kode/peninjauan  (pengurus)
 *
 * Pola file di folder ini:
 *   pengajuan.routes.js      -> daftar alamat + middleware (requireAuth, requireRole, validate)
 *   pengajuan.validation.js  -> skema Joi untuk body/params/query
 *   pengajuan.controller.js  -> membaca req, memanggil service, mengirim res
 *   pengajuan.service.js     -> logika bisnis + akses database (Prisma)
 * Lihat modul "health" sebagai contoh lengkap.
 */
const router = Router();

export default router;
