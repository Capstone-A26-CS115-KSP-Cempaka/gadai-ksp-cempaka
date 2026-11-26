import { api } from './axios';

// Pemanggilan API asisten (FR-26, FR-27). Penanggung jawab: Hafizh.
// Selalu lewat back-end kita, tidak pernah langsung ke layanan AI (NFR-14).

/**
 * POST /api/v1/asisten/chat
 * @param {{ sesi_id: string, pesan: string }} isi
 * @returns {Promise<{ jawaban: string, intent: string, sumber: unknown[], fallback: boolean }>}
 */
export async function kirimPesan(isi) {
  // Batas layanan AI 8 detik di back-end; dilebihkan supaya balasan back-end sempat diterima.
  const { data } = await api.post('/asisten/chat', isi, { timeout: 12000 });
  return data;
}
