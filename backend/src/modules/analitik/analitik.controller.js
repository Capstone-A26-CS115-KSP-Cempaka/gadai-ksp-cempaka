import { analitik, analitikAnggotaRfm, analitikRincian, infoAnalitik } from './analitik.service.js';

/**
 * Controller analitik: membaca query periode, memanggil service, mengirim { data }.
 * Modul: analitik · Penanggung jawab: Patrich
 */
export const ambilBagian = (bagian) => async (req, res, next) => {
  try {
    res.json({ data: await analitik(bagian, req.validated?.query) });
  } catch (err) {
    next(err);
  }
};

export async function ambilInfo(req, res, next) {
  try {
    res.json({ data: await infoAnalitik() });
  } catch (err) {
    next(err);
  }
}

export async function ambilAnggotaRfm(req, res, next) {
  try {
    res.json({ data: await analitikAnggotaRfm(req.validated.query) });
  } catch (err) {
    next(err);
  }
}

export async function ambilRincian(req, res, next) {
  try {
    res.json({ data: await analitikRincian({ ...req.validated.query, ...req.validated.params }) });
  } catch (err) {
    next(err);
  }
}
