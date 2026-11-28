import { api } from './axios';

// Pemanggilan API katalog dan estimasi (FR-04, FR-07). Penanggung jawab: Hafizh.

/**
 * GET /api/v1/katalog/jenis-barang
 * @returns {Promise<{ jenis_barang: object[], ketentuan: { bunga_persen: number, masa_gadai_bulan: number } }>}
 */
export async function ambilJenisBarang() {
  const { data } = await api.get('/katalog/jenis-barang');
  return data;
}

/**
 * GET /api/v1/katalog/estimasi
 * @param {{ merek_id: number, model_id?: number, tahun?: number, jumlah: number }} params
 * @param {AbortSignal} [signal] untuk membatalkan permintaan lama saat isian berubah
 * @returns {Promise<{ nilai_acuan: number, sumber_acuan: string, taksiran: number, pinjaman_maks: number, pinjaman_min: number, estimasi_bunga: number }>}
 */
export async function ambilEstimasi(params, signal) {
  const { data } = await api.get('/katalog/estimasi', { params, signal });
  return data;
}

/**
 * GET /api/v1/katalog/ketentuan (publik, untuk halaman masuk)
 * @returns {Promise<{ bunga_persen: number, masa_gadai_bulan: number, persen_maks_tertinggi: number }>}
 */
export async function ambilKetentuan() {
  const { data } = await api.get('/katalog/ketentuan');
  return data;
}
