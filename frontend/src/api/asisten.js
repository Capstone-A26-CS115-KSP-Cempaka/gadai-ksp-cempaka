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
 * POST /api/v1/asisten/teruskan: buka sesi chat dengan pengurus atas persetujuan anggota (FR-29).
 * @param {{ percakapan_id?: number, pesan?: string }} isi dari jawaban asisten, atau pesan sendiri
 */
export async function teruskanKePengurus(isi) {
  const { data } = await api.post('/asisten/teruskan', isi);
  return data.data;
}

/**
 * GET /api/v1/asisten/pesan-pengurus
 * @returns {Promise<{ sesi: object|null, jam_kerja: boolean, jam_layanan: string }>}
 */
export async function ambilPesanPengurus() {
  const { data } = await api.get('/asisten/pesan-pengurus');
  return data.data;
}

/** POST /api/v1/asisten/pesan-pengurus: pesan lanjutan pada sesi terbuka */
export async function kirimPesanPengurus(isi) {
  const { data } = await api.post('/asisten/pesan-pengurus', { isi });
  return data.data;
}
