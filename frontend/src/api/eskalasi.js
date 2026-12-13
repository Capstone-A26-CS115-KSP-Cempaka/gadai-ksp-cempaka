import { api } from './axios';

// Pesan Anggota: sesi obrolan anggota ↔ pengurus (FR-29). Penanggung jawab: Hafizh (sesi obrolan: Daniel).

/** GET /api/v1/eskalasi @param {'terbuka'|'selesai'} status */
export async function ambilEskalasi(status) {
  const { data } = await api.get('/eskalasi', { params: { status } });
  return data.data;
}

/** GET /api/v1/eskalasi?status=&page=&limit= → { data, meta } (tab Selesai, 20 per halaman). */
export async function ambilEskalasiHalaman(status, page, limit) {
  const { data } = await api.get('/eskalasi', { params: { status, page, limit } });
  return data;
}

/** GET /api/v1/eskalasi/:id → sesi + semua pesan */
export async function ambilSesiEskalasi(id) {
  const { data } = await api.get(`/eskalasi/${id}`);
  return data.data;
}

/** POST /api/v1/eskalasi/:id/pesan → balasan pengurus */
export async function balasEskalasi(id, isi) {
  const { data } = await api.post(`/eskalasi/${id}/pesan`, { isi });
  return data.data;
}

/** PATCH /api/v1/eskalasi/:id → selesai (anggota kembali ke asisten) */
export async function tandaiSelesai(id) {
  const { data } = await api.patch(`/eskalasi/${id}`, { status: 'selesai' });
  return data.data;
}
