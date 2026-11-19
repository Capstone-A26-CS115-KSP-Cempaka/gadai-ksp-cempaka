import { daftarAnggota, detailAnggota, verifikasiAnggota } from './anggota.service.js';

export async function getDaftar(req, res, next) {
  try {
    res.json({ data: await daftarAnggota(req.validated.query) });
  } catch (err) {
    next(err);
  }
}

export async function getDetail(req, res, next) {
  try {
    res.json({ data: await detailAnggota(req.validated.params.id) });
  } catch (err) {
    next(err);
  }
}

export async function patchVerifikasi(req, res, next) {
  try {
    res.json({ data: await verifikasiAnggota(req.validated.params.id, req.body, req.user.id) });
  } catch (err) {
    next(err);
  }
}
