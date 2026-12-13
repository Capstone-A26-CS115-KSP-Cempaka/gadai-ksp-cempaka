import {
  balasEskalasi,
  daftarEskalasi,
  detailEskalasi,
  tandaiSelesai,
} from './eskalasi.service.js';

/** Controller Pesan Anggota (FR-29). Modul: eskalasi · Penanggung jawab: Hafizh (sesi obrolan: Daniel) */
const jalankan = (fn) => async (req, res, next) => {
  try {
    res.json({ data: await fn(req) });
  } catch (err) {
    next(err);
  }
};

/** GET /api/v1/eskalasi: tanpa page → { data: [...] }; dengan page → { data, meta }. */
export async function getDaftar(req, res, next) {
  try {
    const hasil = await daftarEskalasi(req.validated.query);
    res.json(Array.isArray(hasil) ? { data: hasil } : hasil);
  } catch (err) {
    next(err);
  }
}
export const getDetail = jalankan((req) => detailEskalasi(req.validated.params.id));
export const postPesan = jalankan((req) =>
  balasEskalasi(req.user.id, req.validated.params.id, req.body.isi),
);
export const patchStatus = jalankan((req) => tandaiSelesai(req.user.id, req.validated.params.id));
