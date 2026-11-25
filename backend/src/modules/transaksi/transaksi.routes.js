import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { kodeParams, pembayaranBody } from './transaksi.validation.js';
import { getDetail, postPembayaran } from './transaksi.controller.js';

/**
 * Modul: transaksi
 * Penanggung jawab (Project Plan): Daniel
 *
 * Sudah dibuat:
 *   GET  /api/v1/transaksi/:kode             (pengurus) detail + riwayat pembayaran (FR-14)
 *   POST /api/v1/transaksi/:kode/pembayaran  (pengurus) catat bayar bunga + kuitansi KW (FR-13)
 *        400 VALIDASI_GAGAL, 404 TIDAK_DITEMUKAN, 409 KONFLIK (bukan Gadai Aktif / bentrok)
 *
 * Menurut DRAF kontrak API (PRD v2.3), menyusul:
 *   POST /api/v1/transaksi/:kode/tebus  (pengurus)
 *   GET  /api/v1/transaksi/:kode/tagihan  (anggota pemilik transaksi)
 */
const router = Router();

router.use(requireAuth, requireRole('pengurus'));

router.get('/:kode', validate({ params: kodeParams }), getDetail);
router.post(
  '/:kode/pembayaran',
  validate({ params: kodeParams, body: pembayaranBody }),
  postPembayaran,
);

export default router;
