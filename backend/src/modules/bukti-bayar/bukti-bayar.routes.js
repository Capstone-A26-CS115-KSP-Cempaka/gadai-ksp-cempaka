import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { daftarQuery, idParams } from './bukti-bayar.validation.js';
import { getDaftarSaya, getGambar } from './bukti-bayar.controller.js';

/**
 * Modul: bukti-bayar
 * Penanggung jawab (Project Plan): Hafizh (tagihan, unggah, status & gambar) & Daniel (verifikasi)
 *
 * Sudah dibuat:
 *   GET  /api/v1/transaksi/:kode/tagihan      (anggota pemilik) ada di modul transaksi
 *   POST /api/v1/transaksi/:kode/bukti-bayar  (anggota pemilik, multipart) ada di modul transaksi
 *     -> 201 { kode: 'BP-YYMM-NNNN', status: 'menunggu', nominal_tagihan }
 *     -> 400 VALIDASI_GAGAL, 404, 409 (gadai selesai / masih ada bukti menunggu), 415
 *   GET  /api/v1/bukti-bayar?transaksi=GD-…   (anggota: miliknya)
 *   GET  /api/v1/bukti-bayar/:id/gambar       (pengurus, anggota pengunggah; anggota lain 403)
 *
 * Menurut DRAF kontrak API (PRD v2.3), menyusul:
 *   GET   /api/v1/bukti-bayar?status=menunggu  (pengurus)
 *   PATCH /api/v1/bukti-bayar/:id  (pengurus)
 */
const router = Router();

router.use(requireAuth);

// TODO(Daniel): daftar versi pengurus di alamat yang sama, dipilih per peran seperti /pengajuan.
router.get('/', requireRole('anggota'), validate({ query: daftarQuery }), getDaftarSaya);
router.get(
  '/:id/gambar',
  requireRole('anggota', 'pengurus'),
  validate({ params: idParams }),
  getGambar,
);

export default router;
