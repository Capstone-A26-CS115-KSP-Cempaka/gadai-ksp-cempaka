import { api } from './axios';

// Pemanggilan API Gadai Saya (FR-39). Penanggung jawab: Hafizh.

/** GET /api/v1/transaksi → { transaksi: object[], ambang_hari: number } */
export async function ambilGadaiSaya() {
  const { data } = await api.get('/transaksi');
  return data;
}

/** GET /api/v1/transaksi/:kode */
export async function ambilDetailGadai(kode) {
  const { data } = await api.get(`/transaksi/${kode}`);
  return data;
}
