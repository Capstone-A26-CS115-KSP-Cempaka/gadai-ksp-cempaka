import { AppError } from '../../utils/AppError.js';
import { jenisBerkas } from '../../utils/jenisBerkas.js';
import { galatTipe, tipeDiizinkan } from '../../middlewares/upload.js';
import { daftarBuktiSaya, gambarBukti, tagihanSaya, unggahBukti } from './bukti-bayar.service.js';

/**
 * Controller bukti transfer sisi anggota (FR-47, FR-49).
 * Modul: bukti-bayar · Penanggung jawab: Hafizh
 */

/** GET /api/v1/transaksi/:kode/tagihan (anggota pemilik) */
export async function getTagihan(req, res, next) {
  try {
    const { params, query } = req.validated;
    res.json(await tagihanSaya(req.user.id, params.kode, query));
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/v1/transaksi/:kode/bukti-bayar (anggota pemilik).
 * Isi gambar dicek dari byte awalnya karena tipe dari browser bisa dipalsukan.
 * @throws {AppError} 400 gambar kosong, 415 isi berkas bukan JPG/PNG/PDF
 */
export async function postBukti(req, res, next) {
  try {
    if (!req.file) {
      throw AppError.badRequest('Data yang dikirim belum sesuai.', [
        { field: 'gambar', message: 'Unggah gambar bukti transfer.' },
      ]);
    }
    if (!tipeDiizinkan('gambar').includes(jenisBerkas(req.file.buffer))) {
      throw galatTipe('gambar');
    }
    const hasil = await unggahBukti(req.user.id, req.validated.params.kode, req.body, req.file);
    res.status(201).json(hasil);
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/bukti-bayar (anggota: miliknya) */
export async function getDaftarSaya(req, res, next) {
  try {
    res.json({ data: await daftarBuktiSaya(req.user.id, req.validated.query.transaksi) });
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/bukti-bayar/:id/gambar (pengurus, anggota pengunggah), tanpa disimpan peramban. */
export async function getGambar(req, res, next) {
  try {
    const { id } = req.validated.params;
    const berkas = await gambarBukti(req.user, id);
    res.set({
      'Content-Type': berkas.mime,
      'Content-Disposition': `inline; filename="bukti-${id}"`,
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff',
    });
    res.send(berkas.buffer);
  } catch (err) {
    next(err);
  }
}
