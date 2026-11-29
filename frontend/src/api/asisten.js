import { api } from './axios';

// Pemanggilan API asisten (FR-26, FR-27). Penanggung jawab: Hafizh.
// Selalu lewat back-end kita, tidak pernah langsung ke layanan AI (NFR-14).

/**
 * POST /api/v1/asisten/chat
 * @param {{ sesi_id: string, pesan: string }} isi
 * @returns {Promise<{ percakapan_id: number|null, jawaban: string, intent: string|null,
 *   sumber: string[], fallback: boolean }>} fallback true = ai-service sedang tidak bisa dipakai
 */
export async function kirimPesan(isi) {
  // Batas layanan AI 8 detik di back-end; dilebihkan supaya balasan back-end sempat diterima.
  const { data } = await api.post('/asisten/chat', isi, { timeout: 12000 });
  return data;
}

/**
 * POST /api/v1/asisten/teruskan: keluhan diteruskan ke pengurus atas persetujuan anggota (FR-29).
 * @param {number} percakapanId dari jawaban keluhan
 */
export async function teruskanKeluhan(percakapanId) {
  const { data } = await api.post('/asisten/teruskan', { percakapan_id: percakapanId });
  return data.data;
}
