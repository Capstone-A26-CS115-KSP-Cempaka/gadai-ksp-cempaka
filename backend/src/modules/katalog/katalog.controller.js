import { daftarJenisBarang, estimasi, ketentuanUmum } from './katalog.service.js';

/**
 * Controller katalog (FR-04, FR-07). Modul: katalog · Penanggung jawab: Hafizh
 */

/** GET /katalog/jenis-barang → daftar jenis → merek → model → tahun. */
export async function getJenisBarang(_req, res, next) {
  try {
    res.json(await daftarJenisBarang());
  } catch (err) {
    next(err);
  }
}

/** GET /katalog/ketentuan (publik) */
export async function getKetentuan(_req, res, next) {
  try {
    res.json(await ketentuanUmum());
  } catch (err) {
    next(err);
  }
}

/** GET /katalog/estimasi?merek_id&model_id&tahun&jumlah */
export async function getEstimasi(req, res, next) {
  try {
    res.json(await estimasi(req.validated.query));
  } catch (err) {
    next(err);
  }
}
