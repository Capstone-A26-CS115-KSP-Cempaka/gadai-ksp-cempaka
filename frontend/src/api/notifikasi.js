import { api } from './axios';

// Pemanggilan API notifikasi (FR-38). Penanggung jawab: Hafizh.

/**
 * GET /api/v1/notifikasi, 20 per halaman → { data, belum_dibaca, meta: { page, limit, total,
 * total_halaman } }.
 * @param {{ tab?: 'semua'|'pengajuan'|'gadai'|'pendaftaran', page?: number, limit?: number }} params
 */
export async function ambilNotifikasi(params) {
  const { data } = await api.get('/notifikasi', { params });
  return data;
}

/** GET /api/v1/notifikasi/jumlah → { belum_dibaca } (lencana lonceng). */
export async function ambilJumlahNotifikasi() {
  const { data } = await api.get('/notifikasi/jumlah');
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
