import { api } from '@/api/axios';

// API analitik untuk dasbor Pemilik. Penanggung jawab: Dennis.

/** GET /api/v1/analitik/:bagian → data untuk satu grafik */
export async function ambilAnalitik(bagian, periode) {
  const { data } = await api.get(`/analitik/${bagian}`, { params: periode });
  return data.data;
}

/** GET /api/v1/analitik/info → bulan pertama data dan bulan berjalan (WIB) */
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

/** GET /api/v1/analitik/rincian/:bagian → satu halaman baris di balik grafik (pop-up drill-down) */
export async function ambilRincian(bagian, params) {
  const { data } = await api.get(`/analitik/rincian/${bagian}`, { params });
  return data.data;
}
