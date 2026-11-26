import { api } from '@/api/axios';

// API analitik untuk dasbor Pemilik. Penanggung jawab: Dennis.

/** GET /api/v1/analitik/:bagian → data untuk satu grafik */
export async function ambilAnalitik(bagian, periode) {
  const { data } = await api.get(`/analitik/${bagian}`, { params: periode });
  return data.data;
}
