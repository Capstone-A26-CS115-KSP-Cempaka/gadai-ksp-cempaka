import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { getDaftarSaya, getDetailSaya, kodeGadaiParams } from './transaksi.anggota.js';

/**
 * Modul: transaksi
 * Penanggung jawab (Project Plan): Daniel; Hafizh (Gadai Saya: daftar & detail milik anggota)
 *
 * Endpoint menurut DRAF kontrak API (PRD v2.3):
 *   POST /api/v1/transaksi/:kode/pembayaran  (pengurus)
 *   POST /api/v1/transaksi/:kode/tebus  (pengurus)
 *   GET  /api/v1/transaksi/:kode/tagihan  (anggota pemilik transaksi)
 *   GET  /api/v1/transaksi                (anggota: miliknya)
 *   GET  /api/v1/transaksi/:kode          (anggota pemilik; selain itu 404)
 *
 * Pola file di folder ini:
 *   transaksi.routes.js      -> daftar alamat + middleware (requireAuth, requireRole, validate)
 *   transaksi.validation.js  -> skema Joi untuk body/params/query
 *   transaksi.controller.js  -> membaca req, memanggil service, mengirim res
 *   transaksi.service.js     -> logika bisnis + akses database (Prisma)
 * Lihat modul "health" sebagai contoh lengkap.
 */
const router = Router();

router.use(requireAuth);

// TODO(Daniel): versi pengurus/pemilik di alamat yang sama, dipilih per peran seperti /pengajuan.
router.get('/', requireRole('anggota'), getDaftarSaya);
router.get('/:kode', requireRole('anggota'), validate({ params: kodeGadaiParams }), getDetailSaya);

export default router;
