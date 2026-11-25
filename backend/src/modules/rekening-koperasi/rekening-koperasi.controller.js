import {
  buatRekening,
  daftarRekening,
  hapusRekening,
  ubahRekening,
} from './rekening-koperasi.service.js';

/** GET /api/v1/rekening-koperasi (semua peran; anggota: aktif saja) */
export async function getDaftar(req, res, next) {
  try {
    res.json({ data: await daftarRekening(req.user.peran) });
  } catch (err) {
    next(err);
  }
}

// Tambah, ubah, hapus (pengurus) · Daniel
const jalankan =
  (fn, status = 200) =>
  async (req, res, next) => {
    try {
      res.status(status).json({ data: await fn(req) });
    } catch (err) {
      next(err);
    }
  };

export const postBuat = jalankan((req) => buatRekening(req.body), 201);
export const putUbah = jalankan((req) => ubahRekening(req.validated.params.id, req.body));
export const deleteHapus = jalankan((req) => hapusRekening(req.validated.params.id));
