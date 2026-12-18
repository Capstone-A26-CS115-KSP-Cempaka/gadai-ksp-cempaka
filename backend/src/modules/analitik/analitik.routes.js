import { Router } from 'express';
import { requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { BAGIAN } from './analitik.hitung.js';
import {
  periodeQuery,
  rfmAnggotaQuery,
  rincianParams,
  rincianQuery,
  snapshotQuery,
} from './analitik.validation.js';
import { ambilAnggotaRfm, ambilBagian, ambilInfo, ambilRincian } from './analitik.controller.js';

/**
 * Modul: analitik · Penanggung jawab: Patrich (Data Science)
 * Dasbor analitik untuk peran Pemilik (hanya baca). Rumus mengikuti
 * dashboard/notebooks/explanatory-analysis.ipynb dan dihitung langsung dari basis data.
 *
 * Query: bulan_akhir=YYYY-MM (bawaan bulan lalu, WIB) di semua bagian;
 *        jumlah_bulan=1..24 (bawaan 6) hanya di bagian berperiode. Bagian snapshot dihitung
 *        per akhir bulan_akhir saja (periode satu bulan).
 *   GET /api/v1/analitik/tunggakan          BQ1  % gadai aktif menunggak per akhir bulan & per jenis
 *   GET /api/v1/analitik/transaksi-harian   BQ2  rata-rata transaksi per hari loket buka
 *   GET /api/v1/analitik/pendapatan-bunga   BQ3  pendapatan bunga per bulan (bawaan 12 bulan)
 *   GET /api/v1/analitik/jenis-barang       BQ4  komposisi gadai aktif per jenis barang (snapshot)
 *   GET /api/v1/analitik/penyelesaian       BQ5  ditebus vs dilelang per jenis & besar pinjaman
 *   GET /api/v1/analitik/rfm                segmen anggota RFM (snapshot)
 *   GET /api/v1/analitik/binning            kelompok besar pinjaman & lama tunggakan (snapshot)
 *   GET /api/v1/analitik/wilayah            tunggakan & lelang per kecamatan (snapshot)
 *   GET /api/v1/analitik/barang-masuk       gadai baru per jenis barang dalam periode
 *   GET /api/v1/analitik/rfm/anggota        daftar anggota satu segmen RFM (?segmen=pasif-tinggi)
 *   GET /api/v1/analitik/rincian/:bagian  baris di balik satu grafik untuk pop-up (?filter=batang,
 *        &tampilan=jenis|bulan|pinjaman, &halaman, &per_halaman maks. 20); bagian = grafik di atas
 *        kecuali barang-masuk, ditambah lama-tunggakan
 *   GET /api/v1/analitik/info               bulan pertama data dan bulan berjalan (pilihan periode)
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

router.get('/info', ambilInfo);
router.get('/rfm/anggota', validate({ query: rfmAnggotaQuery }), ambilAnggotaRfm);
router.get(
  '/rincian/:bagian',
  validate({ params: rincianParams, query: rincianQuery }),
  ambilRincian,
);

for (const [bagian, { snapshot }] of Object.entries(BAGIAN)) {
  const query = snapshot ? snapshotQuery : periodeQuery;
  router.get(`/${bagian}`, validate({ query }), ambilBagian(bagian));
}

export default router;
