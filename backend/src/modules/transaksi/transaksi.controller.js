import { kirimNotifikasi } from '../notifikasi/notifikasi.service.js';
import {
  batalkanPembayaran,
  batalkanTebus,
  catatPembayaran,
  lelangTransaksi,
  masukLelang,
  detailTransaksi,
  tagihanTebus,
  tebusTransaksi,
} from './transaksi.service.js';

const pelakuDari = (req) => ({ id: req.user.id, ip: req.ip ?? '' });

/** GET /api/v1/transaksi/:kode (pengurus; pemilik hanya baca) */
export async function getDetail(req, res, next) {
  try {
    const data = await detailTransaksi(req.validated.params.kode);
    if (req.user.peran === 'pemilik') {
      // Kode verifikasi (syarat tebus) dan bukti transfer khusus Pengurus.
      delete data.kode_verifikasi;
      delete data.bukti_menunggu;
    }
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

/** POST /api/v1/transaksi/:kode/pembayaran (pengurus) */
export async function postPembayaran(req, res, next) {
  try {
    const data = await catatPembayaran(pelakuDari(req), req.validated.params.kode, req.body);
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
      data: await tagihanTebus(
        req.validated.params.kode,
        req.validated.query?.tanggal,
        req.validated.query?.jumlah_bulan,
      ),
    });
  } catch (err) {
    next(err);
  }
}

/** POST /api/v1/transaksi/:kode/tebus (pengurus) */
export async function postTebus(req, res, next) {
  try {
    const data = await tebusTransaksi(pelakuDari(req), req.validated.params.kode, req.body);
    await kirimNotifikasi('gadai_ditebus', data.kode);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}

/** POST /api/v1/transaksi/:kode/lelang/masuk (pengurus, FR-21) masukkan barang ke lelang */
export async function postMasukLelang(req, res, next) {
  try {
    const pelaku = { id: req.user.id, ip: req.ip ?? '' };
    res.json({ data: await masukLelang(pelaku, req.validated.params.kode) });
  } catch (err) {
    next(err);
  }
}

/** POST /api/v1/transaksi/:kode/lelang (pengurus, FR-21) tandai barang yang dilelang sudah terjual */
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

/** PATCH /api/v1/transaksi/:kode/tebus/batal (pengurus): batalkan tebus tidak valid, hari yang sama */
export async function patchBatalTebus(req, res, next) {
  try {
    const data = await batalkanTebus(pelakuDari(req), req.validated.params.kode, req.body.alasan);
    await kirimNotifikasi('tebus_dibatalkan', data.kode);
    res.json({ data });
  } catch (err) {
    next(err);
  }
}
