import { kirimNotifikasi } from '../notifikasi/notifikasi.service.js';
import {
  batalkanPembayaran,
  catatPembayaran,
  lelangTransaksi,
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
    const data = await catatPembayaran(req.user.id, req.validated.params.kode, req.body);
    await kirimNotifikasi('pembayaran_tercatat', data.kuitansi);
    res.status(201).json({ data });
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
    const data = await tebusTransaksi(req.validated.params.kode, req.body);
    await kirimNotifikasi('gadai_ditebus', data.kode);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

/** POST /api/v1/transaksi/:kode/lelang (pengurus, FR-21) */
export async function postLelang(req, res, next) {
  try {
    const pelaku = { id: req.user.id, ip: req.ip ?? '' };
    res.json({ data: await lelangTransaksi(pelaku, req.validated.params.kode, req.body) });
  } catch (err) {
    next(err);
  }
}

/** PATCH /api/v1/transaksi/:kode/pembayaran/:id/batal (pengurus, FR-16) */
export async function patchBatalPembayaran(req, res, next) {
  try {
    const { kode, id } = req.validated.params;
    const pelaku = { id: req.user.id, ip: req.ip ?? '' };
    res.json({ data: await batalkanPembayaran(pelaku, kode, id, req.body.alasan) });
  } catch (err) {
    next(err);
  }
}
