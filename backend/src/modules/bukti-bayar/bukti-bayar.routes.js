import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { idempoten } from '../../middlewares/idempoten.js';
import {
  daftarQuery,
  getDaftarBukti,
  idParams,
  patchVerifikasi,
  verifikasiBody,
} from './bukti-bayar.verifikasi.js';
import { daftarQuery as daftarSayaQuery } from './bukti-bayar.validation.js';
import { getDaftarSaya, getGambar } from './bukti-bayar.controller.js';

/**
 * Modul: bukti-bayar
 * Penanggung jawab (Project Plan): Hafizh (tagihan, unggah, status & gambar) & Daniel (verifikasi)
 *
 * Sudah dibuat:
 *   GET   /api/v1/transaksi/:kode/tagihan      (anggota pemilik) ada di modul transaksi
 *   POST  /api/v1/transaksi/:kode/bukti-bayar  (anggota pemilik, multipart) ada di modul transaksi
 *     -> 201 { kode: 'BP-YYMM-NNNN', status: 'menunggu', nominal_tagihan }
 *     -> 400 VALIDASI_GAGAL, 404, 409 (gadai selesai / masih ada bukti menunggu), 415
 *   GET   /api/v1/bukti-bayar?status=menunggu  (pengurus) daftar bukti (Daniel); status juga
 *         diterima, ditolak, atau selesai_hari_ini (diverifikasi hari ini WIB);
 *         &page=&limit= (20, maks. 100) -> { data, meta }; tanpa page -> { data } maks. 100
 *         /api/v1/bukti-bayar?transaksi=GD-…   (anggota: miliknya) (Hafizh)
 *   GET   /api/v1/bukti-bayar/:id/gambar       (pengurus, anggota pengunggah; anggota lain 403)
 *   PATCH /api/v1/bukti-bayar/:id              (pengurus) terima → catat bunga / tebus; tolak wajib alasan (Daniel)
 *         terima wajib { mutasi_dikonfirmasi: true, jam_mutasi: 'HH:mm' }; bukti duplikat → 409
 *
 * Pola file di folder ini:
 *   bukti-bayar.verifikasi.js  -> verifikasi pengurus: skema Joi + logika + handler (Daniel)
 *   bukti-bayar.validation.js / .controller.js / .service.js -> unggah & status anggota (Hafizh)
 */
const router = Router();

router.use(requireAuth);

// Satu path dua peran: pengurus melihat semua bukti, anggota hanya miliknya.
const perPeran = (pengurus, anggota) => (req, res, next) =>
  (req.user.peran === 'pengurus' ? pengurus : anggota)(req, res, next);

router.get(
  '/',
  requireRole('anggota', 'pengurus'),
  perPeran(validate({ query: daftarQuery }), validate({ query: daftarSayaQuery })),
  perPeran(getDaftarBukti, getDaftarSaya),
);
router.get(
  '/:id/gambar',
  requireRole('anggota', 'pengurus'),
  validate({ params: idParams }),
  getGambar,
);
router.patch(
  '/:id',
  requireRole('pengurus'),
  validate({ params: idParams, body: verifikasiBody }),
  idempoten,
  patchVerifikasi,
);

export default router;
