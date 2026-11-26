import { daftarPemantauan } from './pemantauan.service.js';

/** GET /api/v1/pemantauan (pengurus, pemilik) */
export async function getDaftar(req, res, next) {
  try {
    res.json(await daftarPemantauan(req.validated.query));
  } catch (err) {
    next(err);
  }
}
