import {
  catatPembayaran,
  detailTransaksi,
  tagihanTebus,
  tebusTransaksi,
} from './transaksi.service.js';

/** GET /api/v1/transaksi/:kode (pengurus) */
export async function getDetail(req, res, next) {
  try {
    res.json({ data: await detailTransaksi(req.validated.params.kode) });
  } catch (err) {
    next(err);
  }
}

/** POST /api/v1/transaksi/:kode/pembayaran (pengurus) */
export async function postPembayaran(req, res, next) {
  try {
    res
      .status(201)
      .json({ data: await catatPembayaran(req.user.id, req.validated.params.kode, req.body) });
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/transaksi/:kode/tagihan (pengurus) */
export async function getTagihan(req, res, next) {
  try {
    res.json({
      data: await tagihanTebus(req.validated.params.kode, req.validated.query?.tanggal),
    });
  } catch (err) {
    next(err);
  }
}

/** POST /api/v1/transaksi/:kode/tebus (pengurus) */
export async function postTebus(req, res, next) {
  try {
    res.json({ data: await tebusTransaksi(req.validated.params.kode, req.body) });
  } catch (err) {
    next(err);
  }
}
