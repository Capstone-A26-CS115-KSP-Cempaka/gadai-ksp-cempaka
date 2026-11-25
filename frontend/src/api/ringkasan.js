import { api } from './axios';

export async function ambilRingkasanDasbor() {
  const { data } = await api.get('/ringkasan');
  return data;
}

export async function ambilTransaksiPemantauan(status = 'semua') {
  const { data } = await api.get('/ringkasan/transaksi-pemantauan', {
    params: status !== 'semua' ? { status } : {},
  });
  return data.data ?? [];
}