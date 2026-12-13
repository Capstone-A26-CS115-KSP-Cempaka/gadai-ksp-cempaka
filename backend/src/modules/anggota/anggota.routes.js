import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import {
  idParams,
  daftarQuery,
  riwayatQuery,
  statusBody,
  verifikasiBody,
} from './anggota.validation.js';
import {
  getDaftar,
  getDetail,
  getProfil,
  getRiwayat,
  patchStatus,
  patchVerifikasi,
} from './anggota.controller.js';

/**
 * Modul: anggota · Penanggung jawab: Daniel · FR-42 verifikasi pendaftaran
 *   GET   /api/v1/anggota?status_akun=menunggu&cari=&urut=terlama|terbaru&page=&limit=
 *         (dengan page → { data, meta }; cari = nama, kode anggota, atau kode DF)
 *   GET   /api/v1/anggota/:id
 *   GET   /api/v1/anggota/:id/profil          (Figma 23: data diri, statistik, barang gadai aktif)
 *   GET   /api/v1/anggota/:id/riwayat?jenis=gadai|pengajuan|pembayaran&page=&limit=  (pengurus)
 *         -> { data, meta }, 20 per halaman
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
router.get('/:id/riwayat', validate({ params: idParams, query: riwayatQuery }), getRiwayat);
router.patch(
  '/:id/verifikasi',
  validate({ params: idParams, body: verifikasiBody }),
  patchVerifikasi,
);

router.patch('/:id/status', validate({ params: idParams, body: statusBody }), patchStatus);

export default router;
