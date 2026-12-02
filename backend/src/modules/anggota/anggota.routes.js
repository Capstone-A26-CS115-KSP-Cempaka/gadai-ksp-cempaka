import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { idParams, daftarQuery, verifikasiBody } from './anggota.validation.js';
import { getDaftar, getDetail, getProfil, patchVerifikasi } from './anggota.controller.js';

/**
 * Modul: anggota · Penanggung jawab: Daniel · FR-42 verifikasi pendaftaran
 *   GET   /api/v1/anggota?status_akun=menunggu
 *   GET   /api/v1/anggota?kode=AG-…            (cari satu anggota, dipakai gadai langsung)
 *   GET   /api/v1/anggota/:id
 *   GET   /api/v1/anggota/:id/profil          (Figma 23: statistik + riwayat gadai/pengajuan/bayar)
 *   PATCH /api/v1/anggota/:id/verifikasi  {aksi:'terima'|'tolak', alasan}
 */
const router = Router();

router.use(requireAuth, requireRole('pengurus'));
router.get('/', validate({ query: daftarQuery }), getDaftar);
router.get('/:id', validate({ params: idParams }), getDetail);
router.get('/:id/profil', validate({ params: idParams }), getProfil);
router.patch(
  '/:id/verifikasi',
  validate({ params: idParams, body: verifikasiBody }),
  patchVerifikasi,
);

export default router;
