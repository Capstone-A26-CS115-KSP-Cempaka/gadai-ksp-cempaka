import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { kodeParams, pembayaranBody, tagihanQuery, tebusBody } from './transaksi.validation.js';
import { getDetail, getTagihan, postPembayaran, postTebus } from './transaksi.controller.js';
import { getDaftarSaya, getDetailSaya } from './transaksi.anggota.js';

/**
 * Modul: transaksi
 * Penanggung jawab (Project Plan): Daniel; Hafizh (Gadai Saya: daftar & detail milik anggota)
 *
 * Sudah dibuat:
 *   GET  /api/v1/transaksi                   (anggota: miliknya) Gadai Saya (FR-39)
 *   GET  /api/v1/transaksi/:kode             (pengurus) detail + riwayat pembayaran (FR-14)
 *                                            (anggota pemilik; selain itu 404) detail Gadai Saya
 *   POST /api/v1/transaksi/:kode/pembayaran  (pengurus) catat bayar bunga + kuitansi KW (FR-13)
 *        400 VALIDASI_GAGAL, 404 TIDAK_DITEMUKAN, 409 KONFLIK (bukan Gadai Aktif / bentrok)
 *   GET  /api/v1/transaksi/:kode/tagihan     (pengurus) rincian biaya tebus per ?tanggal= (BR-05)
 *   POST /api/v1/transaksi/:kode/tebus       (pengurus) tandai Ditebus (FR-15); 409 bila bukan Gadai Aktif
 *
 * Menurut DRAF kontrak API (PRD v2.3), menyusul:
 *   GET  /api/v1/transaksi/:kode/tagihan  versi anggota pemilik transaksi
 */
const router = Router();

router.use(requireAuth);

// TODO(Daniel): daftar versi pengurus/pemilik di alamat yang sama.
router.get('/', requireRole('anggota'), getDaftarSaya);
// Satu path dua peran: pengurus melihat semua transaksi, anggota hanya miliknya.
router.get(
  '/:kode',
  requireRole('anggota', 'pengurus'),
  validate({ params: kodeParams }),
  (req, res, next) => (req.user.peran === 'pengurus' ? getDetail : getDetailSaya)(req, res, next),
);
router.post(
  '/:kode/pembayaran',
  requireRole('pengurus'),
  validate({ params: kodeParams, body: pembayaranBody }),
  postPembayaran,
);

router.get(
  '/:kode/tagihan',
  requireRole('pengurus'),
  validate({ params: kodeParams, query: tagihanQuery }),
  getTagihan,
);
router.post(
  '/:kode/tebus',
  requireRole('pengurus'),
  validate({ params: kodeParams, body: tebusBody }),
  postTebus,
);

export default router;
