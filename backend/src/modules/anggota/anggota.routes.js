import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { idParams, daftarQuery, statusBody, verifikasiBody } from './anggota.validation.js';
import {
  getDaftar,
  getDetail,
  getProfil,
  patchStatus,
  patchVerifikasi,
} from './anggota.controller.js';

/**
 * Modul: anggota · Penanggung jawab: Daniel · FR-42 verifikasi pendaftaran
 *   GET   /api/v1/anggota?status_akun=menunggu
 *   GET   /api/v1/anggota/:id
 *   GET   /api/v1/anggota/:id/profil          (Figma 23: statistik + riwayat gadai/pengajuan/bayar)
 *   GET / dan /:id/profil juga untuk pemilik (hanya baca, tanpa NIK, KTP, alamat, nomor HP)
 *   PATCH /api/v1/anggota/:id/verifikasi  {aksi:'terima'|'tolak', alasan}
 *   PATCH /api/v1/anggota/:id/status      {status_akun:'aktif'|'nonaktif', alasan} (BR-14, diaudit)
 */
const router = Router();

router.use(requireAuth);
// Pemilik hanya baca daftar & profil, tanpa NIK/KTP/alamat (PRD 2.1, IA pemilik "Anggota").
const bacaSaja = requireRole('pengurus', 'pemilik');
router.get('/', bacaSaja, validate({ query: daftarQuery }), getDaftar);
router.get('/:id/profil', bacaSaja, validate({ params: idParams }), getProfil);
router.use(requireRole('pengurus'));
router.get('/:id', validate({ params: idParams }), getDetail);
router.patch(
  '/:id/verifikasi',
  validate({ params: idParams, body: verifikasiBody }),
  patchVerifikasi,
);

router.patch('/:id/status', validate({ params: idParams, body: statusBody }), patchStatus);

export default router;
