import { api } from './axios';

// POST /api/v1/auth/login -> { token, peran, status_akun }
export async function login({ username, password }) {
  const { data } = await api.post('/auth/login', { username, password });
  return data;
}

// GET /api/v1/auth/saya -> { data: { id, username, peran, status_akun, anggota: { nama_sesuai_ktp, kode_anggota, ... } | null } }
export async function ambilProfil() {
  const { data } = await api.get('/auth/saya');
  return data.data;
}

// PATCH /api/v1/auth/kata-sandi { kata_sandi_lama, kata_sandi_baru } -> { message }
export async function ubahKataSandi(body) {
  const { data } = await api.patch('/auth/kata-sandi', body);
  return data;
}
