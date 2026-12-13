import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { upload } from '../../middlewares/upload.js';
import { validate } from '../../middlewares/validate.js';
import { berkasParams, kodeParams, pengajuanBody } from './pengajuan.validation.js';
import {
  getBerkas,
  getDaftar,
  getDetail,
  patchBatal,
  postPengajuan,
} from './pengajuan.controller.js';
import {
  daftarQuery,
  getBerkasPengurus,
  getDaftarPengurus,
  getDetailPengurus,
  patchReview,
  reviewBody,
} from './pengajuan.pengurus.js';
import { peninjauanBody, postPeninjauan } from './pengajuan.peninjauan.js';

/**
 * Modul: pengajuan
 * Penanggung jawab (Project Plan): Hafizh (buat, daftar & detail anggota, batal)
 * & Daniel (review, peninjauan, daftar untuk pengurus/pemilik).
 *
 * Endpoint (PRD v2.3 bagian 9.3):
 *   POST  /api/v1/pengajuan              (anggota Aktif, multipart: data + foto x3 + dokumen 1–5)
 *     -> 201 { kode: 'PG-YYMM-NNNN', status: 'diajukan', ...estimasi }
 *     -> 400 VALIDASI_GAGAL, 400/415 BERKAS_TIDAK_VALID, 403 AKSES_DITOLAK (akun belum Aktif),
 *        409 KONFLIK (sudah 3 pengajuan aktif, BR-13), 422 (tahun tidak diterima)
 *   GET   /api/v1/pengajuan              (anggota: miliknya; pengurus & pemilik: semua, tanpa berkas)
 *         pengurus & pemilik: ?status&cari&jenis_barang_id&urut&bulan=YYYY-MM (WIB); dengan ?page → 20 per halaman
 *         + meta { page, limit, total, total_halaman, jumlah per status } (Pengajuan Masuk)
 *   GET   /api/v1/pengajuan/:kode        (anggota pemilik; selain itu 404)
 *   GET   /api/v1/pengajuan/:kode/berkas/:id  (anggota pemilik: foto & dokumen barang; selain itu 404)
 *                                       (pengurus: berkas barang pengajuan mana pun, untuk review)
 *   PATCH /api/v1/pengajuan/:kode/batal  (anggota pemilik, hanya saat Diajukan; selain itu 409)
 *   PATCH /api/v1/pengajuan/:kode/review, POST /:kode/peninjauan (pengurus) milik Daniel.
 */
const router = Router();

router.use(requireAuth);

// Multer dijalankan dulu supaya field teks multipart terbaca sebelum divalidasi Joi.
router.post(
  '/',
  requireRole('anggota'),
  upload.fields(
    [
      { name: 'foto', maxCount: 3 },
      { name: 'dokumen', maxCount: 5 },
    ],
    { foto: 'Unggah tepat 3 foto barang.', dokumen: 'Dokumen pendukung paling banyak 5 berkas.' },
  ),
  validate({ body: pengajuanBody }),
  postPengajuan,
);
// Satu path dua peran: pengurus (dan pemilik, hanya daftar) melihat semua pengajuan,
// anggota hanya miliknya.
const perPeran = (pengurus, anggota) => (req, res, next) =>
  (req.user.peran === 'anggota' ? anggota : pengurus)(req, res, next);
// Pemilik hanya baca daftar (PRD 2.1); detail berisi id foto/dokumen, jadi tetap pengurus.
router.get(
  '/',
  requireRole('anggota', 'pengurus', 'pemilik'),
  validate({ query: daftarQuery }),
  perPeran(getDaftarPengurus, getDaftar),
);
router.get(
  '/:kode',
  requireRole('anggota', 'pengurus'),
  validate({ params: kodeParams }),
  perPeran(getDetailPengurus, getDetail),
);
router.patch(
  '/:kode/review',
  requireRole('pengurus'),
  validate({ params: kodeParams, body: reviewBody }),
  patchReview,
);
router.get(
  '/:kode/berkas/:id',
  requireRole('anggota', 'pengurus'),
  validate({ params: berkasParams }),
  perPeran(getBerkasPengurus, getBerkas),
);
router.patch('/:kode/batal', requireRole('anggota'), validate({ params: kodeParams }), patchBatal);
router.post(
  '/:kode/peninjauan',
  requireRole('pengurus'),
  validate({ params: kodeParams, body: peninjauanBody }),
  postPeninjauan,
);

export default router;
