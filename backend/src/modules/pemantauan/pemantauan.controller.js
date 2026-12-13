import { daftarLelang, daftarPemantauan, kontakGadai } from './pemantauan.service.js';

/** GET /api/v1/pemantauan (pengurus, pemilik) */
export async function getDaftar(req, res, next) {
  try {
    res.json(await daftarPemantauan(req.validated.query));
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/pemantauan/lelang (pengurus) */
export async function getLelang(req, res, next) {
  try {
    res.json(await daftarLelang(req.validated.query));
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/pemantauan/:kode/kontak (pengurus) — data pribadi, jangan disimpan di cache. */
export async function getKontak(req, res, next) {
  try {
    const data = await kontakGadai(req.validated.params.kode);
    res.set('Cache-Control', 'no-store, private').json({ data });
  } catch (err) {
    next(err);
  }
}
