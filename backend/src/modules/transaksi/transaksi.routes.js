import { Router } from 'express';
import { requireActiveMember, requireAuth, requireRole } from '../../middlewares/auth.js';
import { upload } from '../../middlewares/upload.js';
import { validate } from '../../middlewares/validate.js';
import { idempoten } from '../../middlewares/idempoten.js';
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
  patchBatalTebus,
  postLelang,
  postMasukLelang,
  postPembayaran,
  postTebus,
} from './transaksi.controller.js';
import { getDaftarSaya, getDetailSaya } from './transaksi.anggota.js';
import { dokumenParams, dokumenQuery, getDokumen } from './transaksi.dokumen.js';
import { koreksiBody, patchKoreksi } from './transaksi.koreksi.js';
import {
  buktiBody,
  tagihanQuery as tagihanSayaQuery,
} from '../bukti-bayar/bukti-bayar.validation.js';
import { getTagihan as getTagihanSaya, postBukti } from '../bukti-bayar/bukti-bayar.controller.js';
import { loketBody, postBayarTransfer } from '../bukti-bayar/bukti-bayar.loket.js';
import { getDaftarTagihan, tagihanDaftarQuery } from './transaksi.tagihan.js';

/**
 * Modul: transaksi
 * Penanggung jawab (Project Plan): Daniel; Hafizh (Gadai Saya, tagihan & bukti transfer anggota)
 *
 * Sudah dibuat:
 *   GET  /api/v1/transaksi                   (anggota: miliknya) Gadai Saya (FR-39)
 *                                            (pengurus) daftar Tagihan ?filter=semua|menunggak|tujuh_hari&cari=
 *                                            -> { jumlah: { semua, menunggak, tujuh_hari }, data }
 *   GET  /api/v1/transaksi/:kode             (pengurus) detail + riwayat pembayaran (FR-14)
 *                                            (pemilik) sama, hanya baca, tanpa kode verifikasi & bukti
 *                                            (anggota pemilik; selain itu 404) detail Gadai Saya
 *   PATCH /api/v1/transaksi/:kode            (pengurus) koreksi data salah input + alasan (FR-12)
 *   POST /api/v1/transaksi/:kode/pembayaran  (pengurus) catat bayar bunga tunai + kuitansi KW (FR-13)
 *        body { jumlah_bulan, nominal, uang_diterima? } → nominal dihitung ulang, kembalian
 *        400 VALIDASI_GAGAL / uang kurang, 404, 409 KONFLIK (bukan Gadai Aktif / bentrok / nominal beda)
 *   POST /api/v1/transaksi/:kode/bayar-transfer (pengurus, multipart `gambar`) transfer di tempat:
 *        simpan bukti (sumber loket) + terima; wajib konfirmasi mutasi + jam mutasi
 *   Aksi simpan uang menerima header Idempotency-Key (klik ganda / retry → respons pertama).
 *   GET  /api/v1/transaksi/:kode/tagihan     (pengurus) rincian biaya tebus per ?tanggal= (BR-05)
 *                                            (anggota pemilik) bunga/tebus per ?jenis=&jumlah_bulan=&tanggal= (FR-47)
 *   POST /api/v1/transaksi/:kode/tebus       (pengurus) tandai Ditebus + kuitansi KW (FR-15); 409 bila bukan Gadai Aktif
 *        body { nominal, uang_diterima?, serah_terima: { identitas, barang, kondisi } }
 *   PATCH /api/v1/transaksi/:kode/tebus/batal (pengurus) batalkan tebus tidak valid, hari yang sama + alasan
 *   POST /api/v1/transaksi/:kode/lelang/masuk (pengurus) masukkan ke lelang bila melewati batas lelang → Dilelang (FR-21)
 *        sejak itu terkunci: tidak bisa dibayar, ditebus, atau dibatalkan
 *   POST /api/v1/transaksi/:kode/lelang      (pengurus) tandai Terjual (hanya Dilelang) + tanggal, hasil, selisih (FR-21)
 *   PATCH /api/v1/transaksi/:kode/pembayaran/:id/batal (pengurus) batalkan pembayaran terakhir, hari yang sama + alasan (FR-16)
 *   POST /api/v1/transaksi/:kode/bukti-bayar (anggota pemilik) unggah bukti transfer (FR-47)
 *   GET  /api/v1/transaksi/:kode/dokumen/:jenis (pengurus, anggota pemilik; anggota lain 404)
 *        surat-gadai | kuitansi-bayar?kuitansi=KW-… | kuitansi-tebus, HTML siap cetak (FR-17)
 */
const router = Router();

router.use(requireAuth);

// Satu path dua peran: pengurus melihat semua transaksi, anggota hanya miliknya.
const perPeran = (pengurus, anggota) => (req, res, next) =>
  (req.user.peran === 'pengurus' ? pengurus : anggota)(req, res, next);

router.get(
  '/',
  requireRole('anggota', 'pengurus'),
  perPeran(validate({ query: tagihanDaftarQuery }), (_req, _res, next) => next()),
  perPeran(getDaftarTagihan, getDaftarSaya),
);
router.get(
  '/:kode',
  requireRole('anggota', 'pengurus', 'pemilik'),
  validate({ params: kodeParams }),
  (req, res, next) => (req.user.peran === 'anggota' ? getDetailSaya : getDetail)(req, res, next),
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
  idempoten,
  postPembayaran,
);

router.post(
  '/:kode/lelang/masuk',
  requireRole('pengurus'),
  validate({ params: kodeParams }),
  postMasukLelang,
);
router.post(
  '/:kode/lelang',
  requireRole('pengurus'),
  validate({ params: kodeParams, body: lelangBody }),
  postLelang,
  postMasukLelang,
);
router.patch(
  '/:kode/pembayaran/:id/batal',
  requireRole('pengurus'),
  validate({ params: pembayaranParams, body: batalBody }),
  idempoten,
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
  idempoten,
  postTebus,
);
router.patch(
  '/:kode/tebus/batal',
  requireRole('pengurus'),
  validate({ params: kodeParams, body: batalBody }),
  idempoten,
  patchBatalTebus,
);
router.post(
  '/:kode/bayar-transfer',
  requireRole('pengurus'),
  upload.single('gambar'),
  validate({ params: kodeParams, body: loketBody }),
  idempoten,
  postBayarTransfer,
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
