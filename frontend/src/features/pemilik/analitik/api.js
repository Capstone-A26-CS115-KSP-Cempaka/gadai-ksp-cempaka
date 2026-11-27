import { api } from '@/api/axios';

// API analitik untuk dasbor Pemilik. Penanggung jawab: Dennis.

/** GET /api/v1/analitik/:bagian → data untuk satu grafik */
export async function ambilAnalitik(bagian, periode) {
  const { data } = await api.get(`/analitik/${bagian}`, { params: periode });
  return data.data;
}

/** GET /api/v1/analitik/info → bulan pertama data, bulan berjalan, bawaan, data contoh */
export async function ambilInfo() {
  const { data } = await api.get('/analitik/info');
  return data.data;
}

/** GET /api/v1/analitik/rfm/anggota → daftar anggota satu segmen RFM */
export async function ambilAnggotaRfm(segmen, bulanAkhir) {
  const { data } = await api.get('/analitik/rfm/anggota', {
    params: { segmen, bulan_akhir: bulanAkhir },
  });
  return data.data;
}
