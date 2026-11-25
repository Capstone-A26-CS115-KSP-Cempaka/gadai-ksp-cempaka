import { daftarRekening } from './rekening-koperasi.service.js';

/** GET /api/v1/rekening-koperasi (semua peran; anggota: aktif saja) */
export async function getDaftar(req, res, next) {
  try {
    res.json({ data: await daftarRekening(req.user.peran) });
  } catch (err) {
    next(err);
  }
}
