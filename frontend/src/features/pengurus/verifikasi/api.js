import { api } from '@/api/axios';

/**
 * Daftar anggota per halaman (aturan sama dengan Pemantauan): GET /anggota?page=&limit=&cari=.
 * @returns {Promise<{ data: object[], meta: { page, limit, total, total_halaman } }>}
 */
export async function getDaftarAnggota({ status_akun, cari, urut, page, limit }) {
  const { data } = await api.get('/anggota', {
    params: { status_akun, cari: cari || undefined, urut, page, limit },
  });
  return data;
}

export async function getAnggota(id) {
  const { data } = await api.get(`/anggota/${id}`);
  return data.data;
}

export async function verifikasiAnggota(id, body) {
  const { data } = await api.patch(`/anggota/${id}/verifikasi`, body);
  return data.data;
}

/** PATCH /anggota/:id/status (BR-14): Aktif ↔ Nonaktif, alasan wajib, diaudit. */
export async function ubahStatusAnggota(id, body) {
  const { data } = await api.patch(`/anggota/${id}/status`, body);
  return data.data;
}
