import { api } from './axios';

// Pemanggilan API pengajuan gadai sisi anggota (FR-34, FR-35). Penanggung jawab: Hafizh.

/**
 * POST /api/v1/pengajuan (multipart: isian + foto ×3 + dokumen).
 * @param {FormData} formData
 * @returns {Promise<{ kode: string, status: string, pinjaman_maks: number, pinjaman_min: number }>}
 */
export async function kirimPengajuan(formData) {
  // Unggah 4+ berkas bisa lama di koneksi lambat, jadi batas waktunya lebih longgar.
  const { data } = await api.post('/pengajuan', formData, { timeout: 60000 });
  return data;
}

/** GET /api/v1/pengajuan → { pengajuan: object[], maks_aktif: number, gadai_aktif: number } */
export async function ambilPengajuanSaya() {
  const { data } = await api.get('/pengajuan');
  return data;
}

/** GET /api/v1/pengajuan/:kode */
export async function ambilDetailPengajuan(kode) {
  const { data } = await api.get(`/pengajuan/${kode}`);
  return data;
}

/**
 * GET /api/v1/pengajuan/:kode/berkas/:id
 * @returns {Promise<Blob>} isi foto atau dokumen; perlu token, jadi tidak bisa dipasang langsung di <img src>
 */
export async function ambilBerkasPengajuan(kode, id, signal) {
  const { data } = await api.get(`/pengajuan/${kode}/berkas/${id}`, {
    responseType: 'blob',
    signal,
  });
  return data;
}

/** PATCH /api/v1/pengajuan/:kode/batal */
export async function batalkanPengajuan(kode) {
  const { data } = await api.patch(`/pengajuan/${kode}/batal`);
  return data;
}
