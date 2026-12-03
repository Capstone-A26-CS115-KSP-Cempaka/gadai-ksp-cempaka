import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import {
  getRingkasan as getDasborPemilik,
  getTransaksiPemantauan,
} from './ringkasan.controller.js';
import { getRingkasan } from './ringkasan.peringatan.js';
import { getRingkasanPengurus } from './ringkasan.pengurus.js';
import { transaksiPemantauanQuery } from './ringkasan.validation.js';

/**
 * Modul: ringkasan
 * Penanggung jawab (Project Plan): Atfal; Hafizh (peringatan beranda pengurus, FR-20)
 *
 * Endpoint:
 *   GET /api/v1/ringkasan            (pengurus, pemilik) -> { data: { peringatan } }
 *   GET /api/v1/ringkasan/pemilik    (pemilik)           -> { data: { jumlah_gadai_aktif, ... } }
 *   GET /api/v1/ringkasan/transaksi  (pemilik)           -> { data: [...], meta: { page, limit, total } }
 *   GET /api/v1/ringkasan/pengurus   (pengurus)          -> { data: { bulan_ini, transaksi_terakhir,
 *        pembayaran_terakhir } }  (Daniel, beranda Pengurus)
 */
const router = Router();

router.get('/', requireAuth, requireRole('pengurus', 'pemilik'), getRingkasan);
router.get('/pemilik', requireAuth, requireRole('pemilik'), getDasborPemilik);
router.get('/pengurus', requireAuth, requireRole('pengurus'), getRingkasanPengurus);
router.get(
  '/transaksi',
  requireAuth,
  requireRole('pemilik'),
  validate({ query: transaksiPemantauanQuery }),
  getTransaksiPemantauan,
);

export default router;