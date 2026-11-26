import { daftarParameter, ubahParameter, ubahPersen } from './parameter.service.js';

/** Controller parameter gadai (FR-05). Modul: parameter · Penanggung jawab: Hafizh */
const jalankan = (fn) => async (req, res, next) => {
  try {
    res.json({ data: await fn(req, { id: req.user.id, ip: req.ip ?? '' }) });
  } catch (err) {
    next(err);
  }
};

export const getDaftar = jalankan(() => daftarParameter());
export const putParameter = jalankan((req, pelaku) =>
  ubahParameter(req.validated.params.kunci, req.body.nilai, pelaku),
);
export const putPersen = jalankan((req, pelaku) =>
  ubahPersen(req.validated.params.id, req.body.persen, pelaku),
);
