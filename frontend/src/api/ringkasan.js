import { api } from './axios';

// Ringkasan beranda (FR-20). Penanggung jawab: Hafizh.

/**
 * GET /api/v1/ringkasan (pengurus, pemilik)
 * @returns {Promise<{ peringatan: { pendaftaran_baru: number, pengajuan_baru: number,
 *   menunggu_kedatangan: number, akan_kedaluwarsa: number, berisiko: Record<string, number> } }>}
 */
export async function ambilRingkasan() {
  const { data } = await api.get('/ringkasan');
  return data.data;
}
