import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { BAGIAN } from './analitik.hitung.js';
import { periodeQuery } from './analitik.validation.js';
import { ambilBagian } from './analitik.controller.js';

/**
 * Modul: analitik · Penanggung jawab: Patrich (Data Science)
 * Dasbor analitik untuk peran Pemilik (hanya baca). Rumus mengikuti
 * dashboard/notebooks/explanatory-analysis.ipynb dan dihitung langsung dari basis data.
 *
 * Query bersama: bulan_akhir=YYYY-MM (bawaan bulan lalu, WIB), jumlah_bulan=1..24 (bawaan 6)
 *   GET /api/v1/analitik/tunggakan          BQ1  % gadai aktif menunggak per akhir bulan & per jenis
 *   GET /api/v1/analitik/transaksi-harian   BQ2  rata-rata transaksi per hari loket buka
 *   GET /api/v1/analitik/pendapatan-bunga   BQ3  pendapatan bunga per bulan (bawaan 12 bulan)
 *   GET /api/v1/analitik/jenis-barang       BQ4  komposisi gadai aktif per jenis barang
 *   GET /api/v1/analitik/penyelesaian       BQ5  ditebus vs dilelang per jenis & besar pinjaman
 *   GET /api/v1/analitik/rfm                segmen anggota RFM
 *   GET /api/v1/analitik/binning            kelompok besar pinjaman & lama tunggakan
 *   GET /api/v1/analitik/wilayah            tunggakan & lelang per kecamatan
 *
 * Pola file di folder ini:
 *   analitik.routes.js      -> daftar alamat + middleware (requireAuth, requireRole, validate)
 *   analitik.validation.js  -> skema Joi untuk query periode
 *   analitik.controller.js  -> membaca req, memanggil service, mengirim res
 *   analitik.service.js     -> mengambil data dari Prisma lalu memanggil hitung
 *   analitik.hitung.js      -> rumus murni tanpa basis data (diuji dengan CSV notebook)
 */
const router = Router();

router.use(requireAuth, requireRole('pemilik'));

for (const bagian of Object.keys(BAGIAN)) {
  router.get(`/${bagian}`, validate({ query: periodeQuery }), ambilBagian(bagian));
}

export default router;
