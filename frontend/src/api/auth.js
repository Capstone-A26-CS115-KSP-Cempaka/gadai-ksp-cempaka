import { api } from './axios';

// POST /api/v1/auth/login -> { token, peran, status_akun }
export async function login({ username, password }) {
  const { data } = await api.post('/auth/login', { username, password });
  return data;
}

// GET /api/v1/auth/saya -> { data: { id, username, peran, status_akun, anggota: { nama_sesuai_ktp, kode_anggota, ... } | null } }
/** @param {{ diam?: boolean }} [opsi] diam: sesi kedaluwarsa tidak memindahkan ke /masuk */
export async function ambilProfil(opsi) {
  const { data } = await api.get('/auth/saya', opsi);
  return data.data;
}

// PATCH /api/v1/auth/kata-sandi { kata_sandi_lama, kata_sandi_baru } -> { message }
export async function ubahKataSandi(body) {
  const { data } = await api.patch('/auth/kata-sandi', body);
  return data;
}

// POST /api/v1/auth/saya/nik { pin } -> { data: { nik } }
// Galat: 400 PIN salah (details[0].message), 429 PIN_DIKUNCI (details[0].terkunci_sampai), 409 PIN_BELUM_ADA
export async function lihatNik(pin) {
  const { data } = await api.post('/auth/saya/nik', { pin });
  return data.data;
}
