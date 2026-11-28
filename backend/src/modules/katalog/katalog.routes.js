import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { estimasiQuery } from './katalog.validation.js';
import { getEstimasi, getJenisBarang, getKetentuan } from './katalog.controller.js';

/**
 * Modul: katalog · Penanggung jawab: Hafizh · FR-04, FR-07, FR-08 (PRD v2.3)
 *   GET /api/v1/katalog/ketentuan      (publik) bunga, masa gadai, persen pinjaman tertinggi untuk halaman masuk
 *   GET /api/v1/katalog/jenis-barang   (semua peran yang sudah masuk)
 *   GET /api/v1/katalog/estimasi?merek_id&model_id&tahun&jumlah
 * Endpoint ubah katalog untuk pengurus (Master Data) milik Daniel.
 */
const router = Router();

// Publik: hanya angka ketentuan umum yang juga tertulis di brosur, tanpa data anggota.
router.get('/ketentuan', getKetentuan);
router.use(requireAuth);
router.get('/jenis-barang', getJenisBarang);
router.get('/estimasi', validate({ query: estimasiQuery }), getEstimasi);

export default router;
