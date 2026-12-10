import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import {
  bodyBuat,
  bodyUbah,
  daftarQuery,
  entitasParams,
  idParams,
  riwayatQuery,
} from './master-data.validation.js';
import { deleteHapus, getDaftar, getRiwayat, postBuat, putUbah } from './master-data.controller.js';

/**
 * Modul: master-data · Penanggung jawab: Daniel · FR-04 (ubah), FR-04a, FR-04b
 * :entitas = jenis | merek | model | nilai-acuan (baris tahun & harga model)
 *   GET    /api/v1/master-data/riwayat-harga?entitas=merek|model_tahun&entitas_id
 *   GET    /api/v1/master-data/:entitas?jenis_barang_id|merek_id|model_id  (termasuk nonaktif;
 *          pemilik hanya baca, tanpa sumber harga, PRD 2.1)
 *   POST   /api/v1/master-data/:entitas
 *   PUT    /api/v1/master-data/:entitas/:id  (ubah harga wajib alasan; aktif=false = nonaktifkan)
 *   DELETE /api/v1/master-data/:entitas/:id  (409 bila sudah dipakai)
 * Endpoint baca katalog untuk anggota (/katalog) milik Hafizh.
 */
const router = Router();

router.use(requireAuth);

// Skema body dipilih menurut :entitas, jadi params divalidasi lebih dulu.
const bodySesuai = (skema) => (req, res, next) =>
  validate({ body: skema[req.validated.params.entitas] })(req, res, next);

// Riwayat harga dan semua perubahan hanya untuk pengurus; daftar boleh dibaca pemilik.
// /riwayat-harga dipasang sebelum /:entitas supaya tidak tertangkap sebagai entitas.
router.get(
  '/riwayat-harga',
  requireRole('pengurus'),
  validate({ query: riwayatQuery }),
  getRiwayat,
);
router.get(
  '/:entitas',
  requireRole('pengurus', 'pemilik'),
  validate({ params: entitasParams, query: daftarQuery }),
  getDaftar,
);
router.use(requireRole('pengurus'));
router.post('/:entitas', validate({ params: entitasParams }), bodySesuai(bodyBuat), postBuat);
router.put('/:entitas/:id', validate({ params: idParams }), bodySesuai(bodyUbah), putUbah);
router.delete('/:entitas/:id', validate({ params: idParams }), deleteHapus);

export default router;
