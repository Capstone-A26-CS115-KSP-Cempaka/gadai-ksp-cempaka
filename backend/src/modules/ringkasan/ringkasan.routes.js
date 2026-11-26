import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { getRingkasan as getDasborPemilik, getTransaksiPemantauan } from './ringkasan.controller.js';
import { getRingkasan } from './ringkasan.peringatan.js';

const router = Router();

// Endpoint peringatan beranda Pengurus & Pemilik (FR-20 - Hafizh)
router.get('/', requireAuth, requireRole('pengurus', 'pemilik'), getRingkasan);

// Endpoint dasbor ringkasan & daftar transaksi Pemilik mode baca saja (FR-22 - Atfal)
router.get('/pemilik', requireAuth, requireRole('pemilik'), getDasborPemilik);
router.get('/transaksi', requireAuth, requireRole('pemilik'), getTransaksiPemantauan);

export default router;