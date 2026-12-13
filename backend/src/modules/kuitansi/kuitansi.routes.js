import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { daftarQuery, getDaftar } from './kuitansi.service.js';

/**
 * Modul: kuitansi
 * Penanggung jawab: Daniel
 *
 *   GET /api/v1/kuitansi?jenis=semua|surat|bayar|tebus&cari=&page=&limit=  (pengurus)
 *       -> { data, meta: { page, limit, total, total_halaman } }, 20 per halaman
 *     -> { data: [{ jenis, id?, nomor, transaksi, anggota, nominal, waktu, status: aktif|batal,
 *          alasan_batal?, bisa_batal }] } terbaru dulu, maks 100
 *   Pembatalan: PATCH /transaksi/:kode/pembayaran/:id/batal dan PATCH /transaksi/:kode/tebus/batal.
 */
const router = Router();

router.get('/', requireAuth, requireRole('pengurus'), validate({ query: daftarQuery }), getDaftar);

export default router;
