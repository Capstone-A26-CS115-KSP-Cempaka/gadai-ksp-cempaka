import { api } from '@/api/axios';

// API pembayaran bunga (FR-13, FR-14). Penanggung jawab: Daniel.

export async function ambilTransaksi(kode) {
  const { data } = await api.get(`/transaksi/${kode}`);
  return data.data;
}

/** @param {{ jumlah_bulan: number, tanggal_bayar: string, metode: 'tunai'|'transfer' }} body */
export async function catatPembayaran(kode, body) {
  const { data } = await api.post(`/transaksi/${kode}/pembayaran`, body);
  return data.data;
}
