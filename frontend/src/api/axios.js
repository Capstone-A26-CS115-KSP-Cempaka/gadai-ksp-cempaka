import axios from 'axios';
import { getToken, clearSession } from '@/lib/session';

// Satu-satunya jalan front-end ke back-end (NFR-14).
// Front-end TIDAK boleh memanggil layanan AI atau database langsung.
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  timeout: 15000,
});

// Sisipkan token login ke setiap permintaan.
api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Ubah galat menjadi pesan yang bisa langsung ditampilkan ke pengguna.
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      clearSession();
      // `diam`: halaman publik (landing) cukup menghapus sesi lama tanpa pindah ke /masuk.
      if (!error.config?.diam && window.location.pathname !== '/masuk') {
        window.location.assign('/masuk');
      }
    }
    return Promise.reject(toPesanGalat(error));
  },
);

export function toPesanGalat(error) {
  if (error.code === 'ECONNABORTED') {
    return { message: 'Server terlalu lama merespons. Coba lagi.', details: [] };
  }
  if (!error.response) {
    return { message: 'Tidak dapat terhubung ke server. Periksa koneksi internet.', details: [] };
  }
  const data = error.response.data?.error;
  return {
    status: error.response.status,
    code: data?.code,
    message: data?.message ?? 'Terjadi kesalahan. Coba lagi.',
    details: data?.details ?? [],
  };
}
