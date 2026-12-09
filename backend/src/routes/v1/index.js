import { Router } from 'express';
import healthRoutes from '../../modules/health/health.routes.js';
import authRoutes from '../../modules/auth/auth.routes.js';
import pendaftaranRoutes from '../../modules/pendaftaran/pendaftaran.routes.js';
import anggotaRoutes from '../../modules/anggota/anggota.routes.js';
import berkasRoutes from '../../modules/berkas/berkas.routes.js';
import katalogRoutes from '../../modules/katalog/katalog.routes.js';
import pengajuanRoutes from '../../modules/pengajuan/pengajuan.routes.js';
import transaksiRoutes from '../../modules/transaksi/transaksi.routes.js';
import buktiBayarRoutes from '../../modules/bukti-bayar/bukti-bayar.routes.js';
import rekeningKoperasiRoutes from '../../modules/rekening-koperasi/rekening-koperasi.routes.js';
import pemantauanRoutes from '../../modules/pemantauan/pemantauan.routes.js';
import notifikasiRoutes from '../../modules/notifikasi/notifikasi.routes.js';
import asistenRoutes from '../../modules/asisten/asisten.routes.js';
import eskalasiRoutes from '../../modules/eskalasi/eskalasi.routes.js';
import ringkasanRoutes from '../../modules/ringkasan/ringkasan.routes.js';
import masterDataRoutes from '../../modules/master-data/master-data.routes.js';
import analitikRoutes from '../../modules/analitik/analitik.routes.js';
import parameterRoutes from '../../modules/parameter/parameter.routes.js';
import jejakAuditRoutes from '../../modules/jejak-audit/jejak-audit.routes.js';
import kuitansiRoutes from '../../modules/kuitansi/kuitansi.routes.js';

// Semua alamat API diawali /api/v1 (lihat src/app.js).
const router = Router();

router.use('/health', healthRoutes);
router.use('/auth', authRoutes);
router.use('/pendaftaran', pendaftaranRoutes);
router.use('/anggota', anggotaRoutes);
router.use('/berkas', berkasRoutes);
router.use('/katalog', katalogRoutes);
router.use('/pengajuan', pengajuanRoutes);
router.use('/transaksi', transaksiRoutes);
router.use('/bukti-bayar', buktiBayarRoutes);
router.use('/rekening-koperasi', rekeningKoperasiRoutes);
router.use('/pemantauan', pemantauanRoutes);
router.use('/notifikasi', notifikasiRoutes);
router.use('/asisten', asistenRoutes);
router.use('/eskalasi', eskalasiRoutes);
router.use('/ringkasan', ringkasanRoutes);
router.use('/master-data', masterDataRoutes);
router.use('/analitik', analitikRoutes);
router.use('/parameter', parameterRoutes);
router.use('/jejak-audit', jejakAuditRoutes);
router.use('/kuitansi', kuitansiRoutes);
// Catatan: modul bukti-bayar juga punya alamat di bawah /transaksi/:kode/bukti-bayar.
// Daftarkan route itu di dalam modul transaksi atau bukti-bayar saat fiturnya dibuat.

export default router;
