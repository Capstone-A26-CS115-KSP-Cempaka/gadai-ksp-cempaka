import { api } from '@/api/axios';

// API Master Data (FR-04, FR-04a, FR-04b). entitas = 'merek' | 'model' | 'nilai-acuan'.

export async function daftar(entitas, params) {
  const { data } = await api.get(`/master-data/${entitas}`, { params });
  return data.data;
}

export async function simpan(entitas, id, body) {
  const { data } = id
    ? await api.put(`/master-data/${entitas}/${id}`, body)
    : await api.post(`/master-data/${entitas}`, body);
  return data.data;
}

export async function hapus(entitas, id) {
  await api.delete(`/master-data/${entitas}/${id}`);
}

/** @param {'merek'|'model_tahun'} entitas */
export async function riwayatHarga(entitas, entitas_id) {
  const { data } = await api.get('/master-data/riwayat-harga', { params: { entitas, entitas_id } });
  return data.data;
}
