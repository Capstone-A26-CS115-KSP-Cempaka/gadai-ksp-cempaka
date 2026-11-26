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

/** Rincian biaya tebus pada tanggal itu (BR-05). @param {string} tanggal 'YYYY-MM-DD' */
export async function ambilTagihanTebus(kode, tanggal) {
  const { data } = await api.get(`/transaksi/${kode}/tagihan`, { params: { tanggal } });
  return data.data;
}

/** @param {{ tanggal_tebus: string, metode: 'tunai'|'transfer' }} body */
export async function tebusTransaksi(kode, body) {
  const { data } = await api.post(`/transaksi/${kode}/tebus`, body);
  return data.data;
}

/** Bukti transfer per status (FR-48). @param {'menunggu'|'diterima'|'ditolak'} status */
export async function ambilBukti(status) {
  const { data } = await api.get('/bukti-bayar', { params: { status } });
  return data.data;
}

/** @param {{ aksi: 'terima'|'tolak', alasan?: string }} body */
export async function verifikasiBukti(id, body) {
  const { data } = await api.patch(`/bukti-bayar/${id}`, body);
  return data.data;
}

/** FR-16: batalkan pembayaran valid terakhir; jatuh tempo mundur. */
export async function batalkanPembayaran(kode, id, alasan) {
  const { data } = await api.patch(`/transaksi/${kode}/pembayaran/${id}/batal`, { alasan });
  return data.data;
}
