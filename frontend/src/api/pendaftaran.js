import { api } from './axios';

// Pemanggilan API pendaftaran anggota (FR-41). Penanggung jawab: Hafizh.

/**
 * POST /api/v1/pendaftaran (publik, multipart).
 * @param {FormData} formData nama_sesuai_ktp, nik, alamat, nomor_telepon, username, password, setuju, ktp
 * @returns {Promise<{ kode: string, status: string }>} mis. { kode: 'DF-2611-0001', status: 'menunggu' }
 * @throws {{ message: string, details: {field: string, message: string}[] }} galat dari toPesanGalat
 */
export async function daftar(formData) {
  const { data } = await api.post('/pendaftaran', formData);
  return data;
}
