import { api } from './axios';

// Pemanggilan API notifikasi (FR-38). Penanggung jawab: Hafizh.

/** GET /api/v1/notifikasi → { data: object[], belum_dibaca: number } */
export async function ambilNotifikasi() {
  const { data } = await api.get('/notifikasi');
  return data;
}

/** PATCH /api/v1/notifikasi/:id/dibaca */
export async function tandaiDibaca(id) {
  await api.patch(`/notifikasi/${id}/dibaca`);
}

/** PATCH /api/v1/notifikasi/dibaca */
export async function tandaiSemuaDibaca() {
  await api.patch('/notifikasi/dibaca');
}
