import { api } from './axios';

// Parameter gadai & persentase pinjaman per jenis barang (FR-05). Penanggung jawab: Hafizh.

/**
 * GET /api/v1/parameter (pengurus, pemilik)
 * @returns {Promise<{ parameter: { kunci: string, nilai: number|null, min: number, maks: number,
 *   desimal: number, diubah_oleh: string|null, diubah_pada: string|null }[],
 *   jenis_barang: { id: number, nama: string, persen_pinjaman_maks: number, aktif: boolean }[],
 *   rentang_persen: { min: number, maks: number, desimal: number } }>}
 */
export async function ambilParameter() {
  const { data } = await api.get('/parameter');
  return data.data;
}

/** PUT /api/v1/parameter/:kunci (pengurus) */
export async function ubahParameter(kunci, nilai) {
  const { data } = await api.put(`/parameter/${kunci}`, { nilai });
  return data.data;
}

/** PUT /api/v1/parameter/persen-pinjaman/:id (pengurus) */
export async function ubahPersenPinjaman(id, persen) {
  const { data } = await api.put(`/parameter/persen-pinjaman/${id}`, { persen });
  return data.data;
}
