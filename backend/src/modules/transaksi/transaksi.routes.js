import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { kodeParams, pembayaranBody, tagihanQuery, tebusBody } from './transaksi.validation.js';
import { getDetail, getTagihan, postPembayaran, postTebus } from './transaksi.controller.js';

/**
 * Modul: transaksi
 * Penanggung jawab (Project Plan): Daniel
 *
 * Sudah dibuat:
 *   GET  /api/v1/transaksi/:kode             (pengurus) detail + riwayat pembayaran (FR-14)
 *   POST /api/v1/transaksi/:kode/pembayaran  (pengurus) catat bayar bunga + kuitansi KW (FR-13)
 *        400 VALIDASI_GAGAL, 404 TIDAK_DITEMUKAN, 409 KONFLIK (bukan Gadai Aktif / bentrok)
 *   GET  /api/v1/transaksi/:kode/tagihan     (pengurus) rincian biaya tebus per ?tanggal= (BR-05)
 *   POST /api/v1/transaksi/:kode/tebus       (pengurus) tandai Ditebus (FR-15); 409 bila bukan Gadai Aktif
 *
 * Menurut DRAF kontrak API (PRD v2.3), menyusul:
 *   GET  /api/v1/transaksi/:kode/tagihan  versi anggota pemilik transaksi
 */
const router = Router();

router.use(requireAuth, requireRole('pengurus'));

router.get('/:kode', validate({ params: kodeParams }), getDetail);
router.post(
  '/:kode/pembayaran',
  validate({ params: kodeParams, body: pembayaranBody }),
  postPembayaran,
);

router.get('/:kode/tagihan', validate({ params: kodeParams, query: tagihanQuery }), getTagihan);
router.post('/:kode/tebus', validate({ params: kodeParams, body: tebusBody }), postTebus);

export default router;
