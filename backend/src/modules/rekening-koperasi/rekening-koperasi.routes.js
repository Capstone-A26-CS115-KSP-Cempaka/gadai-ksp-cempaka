import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { deleteHapus, getDaftar, postBuat, putUbah } from './rekening-koperasi.controller.js';
import { buatBody, idParams, ubahBody } from './rekening-koperasi.validation.js';

/**
 * Modul: rekening-koperasi
 * Penanggung jawab (Project Plan): Daniel; Hafizh (GET daftar)
 *
 * Sudah dibuat:
 *   GET    /api/v1/rekening-koperasi      (semua; anggota: aktif saja) (Hafizh)
 *   POST   /api/v1/rekening-koperasi      (pengurus) 201; 409 bank + nomor ganda (Daniel)
 *   PUT    /api/v1/rekening-koperasi/:id  (pengurus) boleh sebagian kolom; 404, 409 (Daniel)
 *   DELETE /api/v1/rekening-koperasi/:id  (pengurus) 409 bila sudah dipakai bukti (Daniel)
 *
 * Pola file di folder ini:
 *   rekening-koperasi.routes.js      -> daftar alamat + middleware (requireAuth, requireRole, validate)
 *   rekening-koperasi.validation.js  -> skema Joi untuk body/params/query
 *   rekening-koperasi.controller.js  -> membaca req, memanggil service, mengirim res
 *   rekening-koperasi.service.js     -> logika bisnis + akses database (Prisma)
 * Lihat modul "health" sebagai contoh lengkap.
 */
const router = Router();

router.get('/', requireAuth, getDaftar);
router.post('/', requireAuth, requireRole('pengurus'), validate({ body: buatBody }), postBuat);
router.put(
  '/:id',
  requireAuth,
  requireRole('pengurus'),
  validate({ params: idParams, body: ubahBody }),
  putUbah,
);
router.delete(
  '/:id',
  requireAuth,
  requireRole('pengurus'),
  validate({ params: idParams }),
  deleteHapus,
);

export default router;
