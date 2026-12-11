import { galatTipe, tipeDiizinkan } from '../../middlewares/upload.js';
import { jenisBerkas } from '../../utils/jenisBerkas.js';
import {
  kirimPesanPengurus,
  sesiPengurusSaya,
  tanyaAsisten,
  teruskanKePengurus,
} from './asisten.service.js';

/** Controller asisten anggota (FR-26, FR-27, FR-29). Modul: asisten · Penanggung jawab: Hafizh */

/**
 * POST /api/v1/asisten/chat. Foto lampiran opsional (maks 2); isinya dicek dari byte awal karena
 * tipe dari browser bisa dipalsukan.
 * @throws {AppError} 415 isi foto bukan JPG/PNG
 */
export async function postChat(req, res, next) {
  try {
    const foto = (req.files ?? []).map((f) => {
      const mime = jenisBerkas(f.buffer);
      // PDF ditolak juga di sini walau lolos filter tipe dari browser: asisten hanya menerima foto.
      if (!tipeDiizinkan('foto').includes(mime)) throw galatTipe('foto');
      return { buffer: f.buffer, mime };
    });
    res.json(await tanyaAsisten(req.user.id, req.body, foto));
  } catch (err) {
    next(err);
  }
}

export async function postTeruskan(req, res, next) {
  try {
    res.json({ data: await teruskanKePengurus(req.user.id, req.body) });
  } catch (err) {
    next(err);
  }
}

export async function getPesanPengurus(req, res, next) {
  try {
    res.json({ data: await sesiPengurusSaya(req.user.id) });
  } catch (err) {
    next(err);
  }
}

export async function postPesanPengurus(req, res, next) {
  try {
    res.json({ data: await kirimPesanPengurus(req.user.id, req.body.isi) });
  } catch (err) {
    next(err);
  }
}
