import { api } from '@/api/axios';

export async function getPendaftaran(status_akun = 'menunggu') {
  const { data } = await api.get('/anggota', { params: { status_akun } });
  return data.data;
}

export async function getAnggota(id) {
  const { data } = await api.get(`/anggota/${id}`);
  return data.data;
}

export async function verifikasiAnggota(id, body) {
  const { data } = await api.patch(`/anggota/${id}/verifikasi`, body);
  return data.data;
}
