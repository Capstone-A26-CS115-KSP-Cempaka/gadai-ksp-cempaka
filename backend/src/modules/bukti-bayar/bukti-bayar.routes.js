import { Router } from 'express';

/**
 * Modul: bukti-bayar
 * Penanggung jawab (Project Plan): Hafizh (unggah) & Daniel (verifikasi)
 *
 * Endpoint menurut DRAF kontrak API (Dokumen Kebutuhan v1.9 bagian 10.3):
 *   POST  /api/v1/transaksi/:kode/bukti-bayar  (anggota, multipart)
 *   GET   /api/v1/bukti-bayar?status=menunggu  (pengurus)
 *   GET   /api/v1/bukti-bayar/:id/gambar  (pengurus, pemilik)
 *   PATCH /api/v1/bukti-bayar/:id  (pengurus)
 *
 * Pola file di folder ini:
 *   bukti-bayar.routes.js      -> daftar alamat + middleware (requireAuth, requireRole, validate)
 *   bukti-bayar.validation.js  -> skema Joi untuk body/params/query
 *   bukti-bayar.controller.js  -> membaca req, memanggil service, mengirim res
 *   bukti-bayar.service.js     -> logika bisnis + akses database (Prisma)
 * Lihat modul "health" sebagai contoh lengkap.
 */
const router = Router();

export default router;
