import { analitik } from './analitik.service.js';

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
