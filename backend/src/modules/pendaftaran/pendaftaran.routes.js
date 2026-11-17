import { Router } from 'express';

/**
 * Modul: pendaftaran
 * Penanggung jawab (Project Plan): Hafizh
 *
 * Endpoint menurut DRAF kontrak API (Dokumen Kebutuhan v1.9 bagian 10.3):
 *   POST /api/v1/pendaftaran  (publik, multipart: nama,nik,username,password,ktp) -> 201 {kode,status:'menunggu'}
 *
 * Pola file di folder ini:
 *   pendaftaran.routes.js      -> daftar alamat + middleware (requireAuth, requireRole, validate)
 *   pendaftaran.validation.js  -> skema Joi untuk body/params/query
 *   pendaftaran.controller.js  -> membaca req, memanggil service, mengirim res
 *   pendaftaran.service.js     -> logika bisnis + akses database (Prisma)
 * Lihat modul "health" sebagai contoh lengkap.
 */
const router = Router();

export default router;
