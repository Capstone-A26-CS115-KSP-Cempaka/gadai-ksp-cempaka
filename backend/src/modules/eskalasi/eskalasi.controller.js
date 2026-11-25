import { daftarEskalasi, tandaiDitindaklanjuti } from './eskalasi.service.js';

/** Controller eskalasi keluhan (FR-29). Modul: eskalasi · Penanggung jawab: Hafizh */
const jalankan = (fn) => async (req, res, next) => {
  try {
    res.json({ data: await fn(req) });
  } catch (err) {
    next(err);
  }
};

export const getDaftar = jalankan((req) => daftarEskalasi(req.validated.query));
export const patchStatus = jalankan((req) =>
  tandaiDitindaklanjuti(req.user.id, req.validated.params.id),
);
