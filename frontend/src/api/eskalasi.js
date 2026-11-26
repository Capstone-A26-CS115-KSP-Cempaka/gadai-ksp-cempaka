import { api } from './axios';

// Keluhan anggota yang diteruskan ke pengurus (FR-29). Penanggung jawab: Hafizh.

/** GET /api/v1/eskalasi @param {'baru'|'ditindaklanjuti'} status */
export async function ambilEskalasi(status) {
  const { data } = await api.get('/eskalasi', { params: { status } });
  return data.data;
}

/** PATCH /api/v1/eskalasi/:id → ditindaklanjuti */
export async function tandaiDitindaklanjuti(id) {
  const { data } = await api.patch(`/eskalasi/${id}`, { status: 'ditindaklanjuti' });
  return data.data;
}
