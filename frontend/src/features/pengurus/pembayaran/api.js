import { api } from '@/api/axios';

// API Pembayaran & Tebus (Pengurus). Penanggung jawab: Daniel.
// Aksi simpan mengirim Idempotency-Key: klik ganda / retry jaringan hanya mencatat sekali.

/**
 * Satu kunci per aksi simpan; buat sekali per isian, kirim ulang kunci yang sama saat retry.
 * randomUUID hanya ada di HTTPS/localhost; demo lewat http + IP LAN memakai getRandomValues.
 */
export const kunciBaru = () =>
  crypto.randomUUID?.() ??
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('');
const denganKunci = (kunci) => ({ headers: { 'Idempotency-Key': kunci } });

/**
 * Daftar Tagihan → { jumlah, data } (+ meta bila page dikirim).
 * @param {{ filter?: 'semua'|'menunggak'|'tujuh_hari', cari?: string, page?: number, limit?: number }} params
 */
export async function ambilTagihan(params) {
  const { data } = await api.get('/transaksi', { params });
  return data;
}

export async function ambilTransaksi(kode) {
  const { data } = await api.get(`/transaksi/${kode}`);
  return data.data;
}

/** Rincian tebus hari ini (BR-05) + `bayar_bunga`: nominal & jatuh tempo baru untuk n bulan. */
export async function ambilTagihanTebus(kode, jumlahBulan = 1) {
  const { data } = await api.get(`/transaksi/${kode}/tagihan`, {
    params: { jumlah_bulan: jumlahBulan },
  });
  return data.data;
}

export async function daftarRekeningAktif() {
  const { data } = await api.get('/rekening-koperasi');
  return (data.data ?? data).filter((r) => r.aktif !== false);
}

/** @param {{ jumlah_bulan: number, nominal: number, uang_diterima: number }} body */
export async function bayarBunga(kode, body, kunci) {
  const { data } = await api.post(`/transaksi/${kode}/pembayaran`, body, denganKunci(kunci));
  return data.data;
}

/** @param {{ nominal: number, uang_diterima: number, serah_terima: object }} body */
export async function tebus(kode, body, kunci) {
  const { data } = await api.post(`/transaksi/${kode}/tebus`, body, denganKunci(kunci));
  return data.data;
}

/** Transfer di tempat: FormData berisi `gambar` + isian bukti (multipart). */
export async function bayarTransfer(kode, formData, kunci) {
  const { data } = await api.post(
    `/transaksi/${kode}/bayar-transfer`,
    formData,
    denganKunci(kunci),
  );
  return data.data;
}

/**
 * Bukti transfer per status (FR-48); selesai_hari_ini = diterima/ditolak yang diverifikasi hari ini.
 * @param {'menunggu'|'diterima'|'ditolak'|'selesai_hari_ini'} status
 */
export async function ambilBukti(status) {
  const { data } = await api.get('/bukti-bayar', { params: { status } });
  return data.data;
}

/** Bukti per halaman → { data, meta: { page, limit, total, total_halaman } }. */
export async function ambilBuktiHalaman(status, page, limit) {
  const { data } = await api.get('/bukti-bayar', { params: { status, page, limit } });
  return data;
}

/** Jumlah seluruh bukti Menunggu (lencana), tidak terpotong batas daftar. */
export async function ambilJumlahBukti() {
  return (await ambilBuktiHalaman('menunggu', 1, 1)).meta.total;
}

/** @param {{ aksi: 'terima', mutasi_dikonfirmasi: true, jam_mutasi: string } | { aksi: 'tolak', alasan: string }} body */
export async function verifikasiBukti(id, body, kunci) {
  const { data } = await api.patch(`/bukti-bayar/${id}`, body, denganKunci(kunci));
  return data.data;
}

/**
 * Riwayat & kuitansi per halaman → { data, meta: { page, limit, total, total_halaman } }.
 * @param {{ jenis?: 'semua'|'surat'|'bayar'|'tebus', cari?: string, page?: number, limit?: number }} params
 */
export async function ambilKuitansi(params) {
  const { data } = await api.get('/kuitansi', { params });
  return data;
}

/** Batalkan kuitansi (hari yang sama, alasan wajib): bayar bunga atau penebusan. */
export async function batalkanKuitansi(k, alasan, kunci) {
  const url =
    k.jenis === 'tebus'
      ? `/transaksi/${k.transaksi}/tebus/batal`
      : `/transaksi/${k.transaksi}/pembayaran/${k.id}/batal`;
  const { data } = await api.patch(url, { alasan }, denganKunci(kunci));
  return data.data;
}
