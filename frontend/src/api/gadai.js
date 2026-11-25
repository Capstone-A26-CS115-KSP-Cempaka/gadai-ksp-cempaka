import { api } from './axios';

// Pemanggilan API Gadai Saya & bukti transfer (FR-39, FR-47, FR-49). Penanggung jawab: Hafizh.

/** GET /api/v1/transaksi → { transaksi: object[], ambang_hari: number } */
export async function ambilGadaiSaya() {
  const { data } = await api.get('/transaksi');
  return data;
}

/** GET /api/v1/transaksi/:kode */
export async function ambilDetailGadai(kode) {
  const { data } = await api.get(`/transaksi/${kode}`);
  return data;
}

/**
 * GET /api/v1/transaksi/:kode/tagihan
 * @param {{ jenis: 'bunga'|'tebus', jumlah_bulan?: number, tanggal: string }} params
 */
export async function ambilTagihan(kode, params) {
  const { data } = await api.get(`/transaksi/${kode}/tagihan`, { params });
  return data;
}

/**
 * GET /api/v1/transaksi/:kode/dokumen/:jenis
 * @param {'surat-gadai'|'kuitansi-bayar'|'kuitansi-tebus'} jenis
 * @param {string} [kuitansi] nomor KW, wajib untuk kuitansi-bayar
 * @returns {Promise<string>} HTML siap cetak
 */
export async function ambilDokumen(kode, jenis, kuitansi) {
  const { data } = await api.get(`/transaksi/${kode}/dokumen/${jenis}`, { params: { kuitansi } });
  return data;
}

/** GET /api/v1/rekening-koperasi: rekening tujuan yang aktif. */
export async function ambilRekening() {
  const { data } = await api.get('/rekening-koperasi');
  return data.data;
}

/**
 * POST /api/v1/transaksi/:kode/bukti-bayar (multipart).
 * @param {FormData} formData
 * @returns {Promise<{ kode: string, status: 'menunggu', nominal_tagihan: number }>}
 */
export async function kirimBukti(kode, formData) {
  const { data } = await api.post(`/transaksi/${kode}/bukti-bayar`, formData, { timeout: 60000 });
  return data;
}

/** GET /api/v1/bukti-bayar: bukti milik sendiri untuk satu gadai, terbaru dulu. */
export async function ambilBuktiSaya(kode) {
  const { data } = await api.get('/bukti-bayar', { params: { transaksi: kode } });
  return data.data;
}

/** GET /api/v1/bukti-bayar/:id/gambar; perlu token, jadi tidak bisa dipasang langsung di <img src>. */
export async function ambilGambarBukti(id, signal) {
  const { data } = await api.get(`/bukti-bayar/${id}/gambar`, { responseType: 'blob', signal });
  return data;
}
