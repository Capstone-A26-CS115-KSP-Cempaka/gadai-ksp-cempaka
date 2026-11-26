import { api } from './axios';

// Ringkasan beranda (FR-20 & FR-22). Penanggung jawab: Hafizh (peringatan) & Atfal (dasbor pemilik).

/**
 * GET /api/v1/ringkasan (pengurus, pemilik)
 * @returns {Promise<{ peringatan: { pendaftaran_baru: number, pengajuan_baru: number,
 *   menunggu_kedatangan: number, akan_kedaluwarsa: number, berisiko: Record<string, number> } }>}
 */
export async function ambilRingkasan() {
  const { data } = await api.get('/ringkasan');
  return data.data;
}

/**
 * GET /api/v1/ringkasan/pemilik (pemilik)
 */
export async function ambilRingkasanDasbor() {
  const { data } = await api.get('/ringkasan/pemilik');
  return data.data;
}

/**
 * GET /api/v1/ringkasan/transaksi (pemilik - mode baca saja tanpa NIK/foto KTP)
 */
export async function ambilTransaksiPemantauan(params = {}) {
  const { data } = await api.get('/ringkasan/transaksi', { params });
  return {
    items: data.data ?? [],
    meta: data.meta ?? { page: 1, limit: 20, total: 0, total_halaman: 1 },
  };
}
