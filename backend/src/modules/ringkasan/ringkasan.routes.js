import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import {
  getRingkasan as getDasborPemilik,
  getTransaksiPemantauan,
} from './ringkasan.controller.js';
import { getLencana, getRingkasan } from './ringkasan.peringatan.js';
import { getRingkasanPengurus } from './ringkasan.pengurus.js';
import { getRekap, getRekapEkspor, rekapQuery } from './ringkasan.rekap.js';
import { transaksiPemantauanQuery } from './ringkasan.validation.js';

/**
 * Modul: ringkasan
 * Penanggung jawab (Project Plan): Atfal; Hafizh (peringatan beranda pengurus, FR-20)
 *
 * Endpoint:
 *   GET /api/v1/ringkasan            (pengurus, pemilik) -> { data: { peringatan } }
 *   GET /api/v1/ringkasan/lencana    (pengurus)          -> { data: { pendaftaran, pengajuan, eskalasi } }
 *        (angka badge menu samping; hanya hitungan)
 *   GET /api/v1/ringkasan/pemilik    (pemilik)           -> { data: { jumlah_gadai_aktif, ... } }
 *   GET /api/v1/ringkasan/transaksi  (pemilik)           -> { data: [...], meta: { page, limit, total } }
 *   GET /api/v1/ringkasan/pengurus   (pengurus)          -> { data: { bulan_ini, transaksi_terakhir,
 *        pembayaran_terakhir } }  (Daniel, beranda Pengurus)
 *   GET /api/v1/ringkasan/rekap?bulan=YYYY-MM         (pengurus, pemilik) -> { data: rekap } (FR-24)
 *   GET /api/v1/ringkasan/rekap/ekspor?bulan=YYYY-MM  (pengurus, pemilik) -> unduhan CSV
 */
const router = Router();

router.get('/', requireAuth, requireRole('pengurus', 'pemilik'), getRingkasan);
router.get('/lencana', requireAuth, requireRole('pengurus'), getLencana);
router.get('/pemilik', requireAuth, requireRole('pemilik'), getDasborPemilik);
router.get('/pengurus', requireAuth, requireRole('pengurus'), getRingkasanPengurus);
router.get(
  '/transaksi',
  requireAuth,
  requireRole('pemilik'),
  validate({ query: transaksiPemantauanQuery }),
  getTransaksiPemantauan,
);
const rekap = [requireAuth, requireRole('pengurus', 'pemilik'), validate({ query: rekapQuery })];
router.get('/rekap', ...rekap, getRekap);
router.get('/rekap/ekspor', ...rekap, getRekapEkspor);

export default router;
