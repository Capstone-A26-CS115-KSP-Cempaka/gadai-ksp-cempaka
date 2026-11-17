import { Router } from 'express';

/**
 * Modul: transaksi
 * Penanggung jawab (Project Plan): Daniel
 *
 * Endpoint menurut DRAF kontrak API (Dokumen Kebutuhan v1.9 bagian 10.3):
 *   POST /api/v1/transaksi/:kode/pembayaran  (pengurus)
 *   POST /api/v1/transaksi/:kode/tebus  (pengurus)
 *   GET  /api/v1/transaksi/:kode/tagihan  (anggota pemilik transaksi)
 *
 * Pola file di folder ini:
 *   transaksi.routes.js      -> daftar alamat + middleware (requireAuth, requireRole, validate)
 *   transaksi.validation.js  -> skema Joi untuk body/params/query
 *   transaksi.controller.js  -> membaca req, memanggil service, mengirim res
 *   transaksi.service.js     -> logika bisnis + akses database (Prisma)
 * Lihat modul "health" sebagai contoh lengkap.
 */
const router = Router();

export default router;
