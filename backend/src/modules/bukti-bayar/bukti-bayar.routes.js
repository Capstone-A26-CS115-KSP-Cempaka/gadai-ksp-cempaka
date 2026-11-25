import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import {
  daftarQuery,
  getDaftarBukti,
  idParams,
  patchVerifikasi,
  verifikasiBody,
} from './bukti-bayar.verifikasi.js';

/**
 * Modul: bukti-bayar
 * Penanggung jawab (Project Plan): Hafizh (unggah) & Daniel (verifikasi)
 *
 * Sudah dibuat (Daniel, bukti-bayar.verifikasi.js):
 *   GET   /api/v1/bukti-bayar?status=menunggu  (pengurus) daftar bukti
 *   PATCH /api/v1/bukti-bayar/:id  (pengurus) terima → catat bunga / tebus; tolak wajib alasan
 *   Gambar bukti dibuka lewat GET /api/v1/berkas/:berkas_id (pengurus, modul berkas).
 *
 * Endpoint menurut DRAF kontrak API (PRD v2.3), menyusul (Hafizh):
 *   POST  /api/v1/transaksi/:kode/bukti-bayar  (anggota, multipart)
 *
 * Pola file di folder ini:
 *   bukti-bayar.routes.js      -> daftar alamat + middleware (requireAuth, requireRole, validate)
 *   bukti-bayar.verifikasi.js  -> verifikasi pengurus: skema Joi + logika + handler (Daniel)
 *   bukti-bayar.validation.js / .controller.js / .service.js -> unggah anggota (Hafizh)
 */
const router = Router();

router.get(
  '/',
  requireAuth,
  requireRole('pengurus'),
  validate({ query: daftarQuery }),
  getDaftarBukti,
);
router.patch(
  '/:id',
  requireAuth,
  requireRole('pengurus'),
  validate({ params: idParams, body: verifikasiBody }),
  patchVerifikasi,
);

export default router;
