import { Router } from 'express';
import { requireActiveMember, requireAuth, requireRole } from '../../middlewares/auth.js';
import { upload } from '../../middlewares/upload.js';
import { validate } from '../../middlewares/validate.js';
import {
  batalBody,
  kodeParams,
  lelangBody,
  pembayaranBody,
  pembayaranParams,
  tagihanQuery,
  tebusBody,
} from './transaksi.validation.js';
import {
  getDetail,
  getTagihan,
  patchBatalPembayaran,
  postLelang,
  postPembayaran,
  postTebus,
} from './transaksi.controller.js';
import { getDaftarSaya, getDetailSaya } from './transaksi.anggota.js';
import { dokumenParams, dokumenQuery, getDokumen } from './transaksi.dokumen.js';
import { koreksiBody, patchKoreksi } from './transaksi.koreksi.js';
import { gadaiLangsungBody, postGadaiLangsung } from './transaksi.langsung.js';
import {
  buktiBody,
  tagihanQuery as tagihanSayaQuery,
} from '../bukti-bayar/bukti-bayar.validation.js';
import { getTagihan as getTagihanSaya, postBukti } from '../bukti-bayar/bukti-bayar.controller.js';

/**
 * Modul: transaksi
 * Penanggung jawab (Project Plan): Daniel; Hafizh (Gadai Saya, tagihan & bukti transfer anggota)
 *
 * Sudah dibuat:
 *   GET  /api/v1/transaksi                   (anggota: miliknya) Gadai Saya (FR-39)
 *   POST /api/v1/transaksi                   (pengurus) gadai langsung di kantor (FR-06)
 *   GET  /api/v1/transaksi/:kode             (pengurus) detail + riwayat pembayaran (FR-14)
 *                                            (anggota pemilik; selain itu 404) detail Gadai Saya
 *   PATCH /api/v1/transaksi/:kode            (pengurus) koreksi data salah input + alasan (FR-12)
 *   POST /api/v1/transaksi/:kode/pembayaran  (pengurus) catat bayar bunga + kuitansi KW (FR-13)
 *        400 VALIDASI_GAGAL, 404 TIDAK_DITEMUKAN, 409 KONFLIK (bukan Gadai Aktif / bentrok)
 *   GET  /api/v1/transaksi/:kode/tagihan     (pengurus) rincian biaya tebus per ?tanggal= (BR-05)
 *                                            (anggota pemilik) bunga/tebus per ?jenis=&jumlah_bulan=&tanggal= (FR-47)
 *   POST /api/v1/transaksi/:kode/tebus       (pengurus) tandai Ditebus (FR-15); 409 bila bukan Gadai Aktif
 *   POST /api/v1/transaksi/:kode/lelang      (pengurus) tandai Dilelang bila Siap lelang + selisih (FR-21)
 *   PATCH /api/v1/transaksi/:kode/pembayaran/:id/batal (pengurus) batalkan pembayaran terakhir + alasan (FR-16)
 *   POST /api/v1/transaksi/:kode/bukti-bayar (anggota pemilik) unggah bukti transfer (FR-47)
 *   GET  /api/v1/transaksi/:kode/dokumen/:jenis (pengurus, anggota pemilik; anggota lain 403)
 *        surat-gadai | kuitansi-bayar?kuitansi=KW-… | kuitansi-tebus, HTML siap cetak (FR-17)
 */
const router = Router();

router.use(requireAuth);

// Satu path dua peran: pengurus melihat semua transaksi, anggota hanya miliknya.
const perPeran = (pengurus, anggota) => (req, res, next) =>
  (req.user.peran === 'pengurus' ? pengurus : anggota)(req, res, next);

// TODO(Daniel): daftar versi pengurus/pemilik di alamat yang sama.
router.get('/', requireRole('anggota'), getDaftarSaya);
router.post('/', requireRole('pengurus'), validate({ body: gadaiLangsungBody }), postGadaiLangsung);
router.get(
  '/:kode',
  requireRole('anggota', 'pengurus'),
  validate({ params: kodeParams }),
  perPeran(getDetail, getDetailSaya),
);
router.patch(
  '/:kode',
  requireRole('pengurus'),
  validate({ params: kodeParams, body: koreksiBody }),
  patchKoreksi,
);
router.post(
  '/:kode/pembayaran',
  requireRole('pengurus'),
  validate({ params: kodeParams, body: pembayaranBody }),
  postPembayaran,
);

router.post(
  '/:kode/lelang',
  requireRole('pengurus'),
  validate({ params: kodeParams, body: lelangBody }),
  postLelang,
);
router.patch(
  '/:kode/pembayaran/:id/batal',
  requireRole('pengurus'),
  validate({ params: pembayaranParams, body: batalBody }),
  patchBatalPembayaran,
);

// Query tiap peran berbeda, jadi skemanya juga dipilih per peran.
router.get(
  '/:kode/tagihan',
  requireRole('anggota', 'pengurus'),
  perPeran(
    validate({ params: kodeParams, query: tagihanQuery }),
    validate({ params: kodeParams, query: tagihanSayaQuery }),
  ),
  perPeran(getTagihan, getTagihanSaya),
);
router.post(
  '/:kode/tebus',
  requireRole('pengurus'),
  validate({ params: kodeParams, body: tebusBody }),
  postTebus,
);
router.get(
  '/:kode/dokumen/:jenis',
  requireRole('anggota', 'pengurus'),
  validate({ params: dokumenParams, query: dokumenQuery }),
  getDokumen,
);
// Multer dijalankan dulu supaya field teks multipart terbaca sebelum divalidasi Joi.
router.post(
  '/:kode/bukti-bayar',
  requireRole('anggota'),
  requireActiveMember,
  upload.single('gambar'),
  validate({ params: kodeParams, body: buktiBody }),
  postBukti,
);

export default router;
