import { Router } from 'express';
import { upload } from '../../middlewares/upload.js';
import { validate } from '../../middlewares/validate.js';
import { pendaftaranBody } from './pendaftaran.validation.js';
import { postPendaftaran } from './pendaftaran.controller.js';

/**
 * Modul: pendaftaran
 * Penanggung jawab (Project Plan): Hafizh
 *
 * Endpoint (PRD v2.3 bagian 9.3):
 *   POST /api/v1/pendaftaran  (publik, multipart)
 *     field: nama_sesuai_ktp, nik, alamat, nomor_telepon, username, password, setuju,
 *            ktp (berkas JPG/PNG maks. 2 MB)
 *     -> 201 { kode: 'DF-YYMM-NNNN', status: 'menunggu' }
 *     -> 400 VALIDASI_GAGAL (details per kolom), 400/415 BERKAS_TIDAK_VALID,
 *        409 KONFLIK (NIK atau username sudah terdaftar)
 *
 * Pola file di folder ini:
 *   pendaftaran.routes.js      -> daftar alamat + middleware (requireAuth, requireRole, validate)
 *   pendaftaran.validation.js  -> skema Joi untuk body/params/query
 *   pendaftaran.controller.js  -> membaca req, memanggil service, mengirim res
 *   pendaftaran.service.js     -> logika bisnis + akses database (Prisma)
 * Lihat modul "health" sebagai contoh lengkap.
 */
const router = Router();

// Multer dijalankan dulu supaya field teks multipart terbaca sebelum divalidasi Joi.
router.post('/', upload.single('ktp'), validate({ body: pendaftaranBody }), postPendaftaran);

export default router;
