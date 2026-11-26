import { api } from './axios';

// Ringkasan beranda (FR-20 & FR-22). Penanggung jawab: Hafizh & Atfal.

export async function ambilRingkasan() {
  const { data } = await api.get('/ringkasan');
  return data.data;
}

export async function ambilRingkasanDasbor() {
  const { data } = await api.get('/ringkasan/pemilik');
  return data;
}

export async function ambilTransaksiPemantauan(params = {}) {
  const { data } = await api.get('/ringkasan/transaksi', { params });
  return data.data;
}
