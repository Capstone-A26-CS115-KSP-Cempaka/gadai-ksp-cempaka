import { Router } from 'express';

/**
 * Modul: anggota
 * Penanggung jawab (Project Plan): Daniel
 *
 * Endpoint menurut DRAF kontrak API (Dokumen Kebutuhan v1.9 bagian 10.3):
 *   PATCH /api/v1/anggota/:id/verifikasi  (pengurus) {aksi:'terima'|'tolak',alasan}
 *
 * Pola file di folder ini:
 *   anggota.routes.js      -> daftar alamat + middleware (requireAuth, requireRole, validate)
 *   anggota.validation.js  -> skema Joi untuk body/params/query
 *   anggota.controller.js  -> membaca req, memanggil service, mengirim res
 *   anggota.service.js     -> logika bisnis + akses database (Prisma)
 * Lihat modul "health" sebagai contoh lengkap.
 */
const router = Router();

export default router;
