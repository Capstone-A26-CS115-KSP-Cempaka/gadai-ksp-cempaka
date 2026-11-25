import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { getRingkasan } from './ringkasan.peringatan.js';

/**
 * Modul: ringkasan
 * Penanggung jawab (Project Plan): Atfal; Hafizh (peringatan beranda pengurus, FR-20)
 *
 * Sudah dibuat:
 *   GET /api/v1/ringkasan  (pengurus, pemilik) -> { data: { peringatan } }
 * Kartu dasbor FR-22 ditambahkan Atfal di balasan yang sama.
 *
 * Endpoint menurut DRAF kontrak API (PRD v2.3):
 *   Dasbor ringkasan Pemilik, rekap bulanan, ekspor, jejak audit (lihat Dokumen Kebutuhan)
 *
 * Pola file di folder ini:
 *   ringkasan.routes.js      -> daftar alamat + middleware (requireAuth, requireRole, validate)
 *   ringkasan.validation.js  -> skema Joi untuk body/params/query
 *   ringkasan.controller.js  -> membaca req, memanggil service, mengirim res
 *   ringkasan.service.js     -> logika bisnis + akses database (Prisma)
 * Lihat modul "health" sebagai contoh lengkap.
 */
const router = Router();

router.get('/', requireAuth, requireRole('pengurus', 'pemilik'), getRingkasan);

export default router;
