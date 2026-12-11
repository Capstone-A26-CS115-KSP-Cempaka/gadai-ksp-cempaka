import { getDaftarTransaksiPemantauan, getRingkasanDasbor } from './ringkasan.service.js';

export async function getRingkasan(_req, res, next) {
  try {
    const data = await getRingkasanDasbor();
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

export async function getTransaksiPemantauan(req, res, next) {
  try {
    const query = req.validated?.query ?? req.query;
    const hasil = await getDaftarTransaksiPemantauan(query);
    res.json({ data: hasil.items, meta: hasil.meta });
  } catch (err) {
    next(err);
  }
}
