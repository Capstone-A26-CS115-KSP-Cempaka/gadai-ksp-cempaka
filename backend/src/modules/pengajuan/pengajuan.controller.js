import { AppError } from '../../utils/AppError.js';
import { jenisBerkas } from '../../utils/jenisBerkas.js';
import {
  batalkanPengajuan,
  berkasPengajuanSaya,
  buatPengajuan,
  daftarPengajuanSaya,
  detailPengajuanSaya,
} from './pengajuan.service.js';

/**
 * Controller pengajuan gadai sisi anggota (FR-34, FR-35).
 * Modul: pengajuan · Penanggung jawab: Hafizh
 */

const FOTO = ['image/jpeg', 'image/png'];
const DOKUMEN = [...FOTO, 'application/pdf'];

/**
 * POST /api/v1/pengajuan: cek berkas (tepat 3 foto, minimal 1 dokumen; BR-15) lalu simpan.
 * Isi berkas dicek dari byte awalnya karena tipe dari browser bisa dipalsukan.
 * @returns 201 { kode, status, estimasi_taksiran, pinjaman_maks, pinjaman_min, estimasi_bunga, sumber_acuan }
 * @throws {AppError} 400 jumlah berkas salah, 415 isi berkas bukan JPG/PNG/PDF
 */
export async function postPengajuan(req, res, next) {
  try {
    const foto = req.files?.foto ?? [];
    const dokumen = req.files?.dokumen ?? [];
    const details = [];
    if (foto.length !== 3) details.push({ field: 'foto', message: 'Unggah tepat 3 foto barang.' });
    if (!dokumen.length) details.push({ field: 'dokumen', message: 'Unggah minimal 1 dokumen.' });
    if (details.length) throw AppError.badRequest('Data yang dikirim belum sesuai.', details);

    if (foto.some((f) => !FOTO.includes(jenisBerkas(f.buffer)))) {
      throw new AppError(415, 'BERKAS_TIDAK_VALID', 'Foto barang harus JPG atau PNG.');
    }
    if (dokumen.some((f) => !DOKUMEN.includes(jenisBerkas(f.buffer)))) {
      throw new AppError(415, 'BERKAS_TIDAK_VALID', 'Dokumen harus JPG, PNG, atau PDF.');
    }
    res.status(201).json(await buatPengajuan(req.user.id, req.body, { foto, dokumen }));
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/pengajuan: pengajuan milik anggota yang masuk. */
export async function getDaftar(req, res, next) {
  try {
    res.json(await daftarPengajuanSaya(req.user.id));
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/pengajuan/:kode: detail pengajuan milik anggota. */
export async function getDetail(req, res, next) {
  try {
    res.json(await detailPengajuanSaya(req.user.id, req.validated.params.kode));
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/pengajuan/:kode/berkas/:id: isi foto/dokumen milik anggota, tanpa disimpan peramban. */
export async function getBerkas(req, res, next) {
  try {
    const { kode, id } = req.validated.params;
    const berkas = await berkasPengajuanSaya(req.user.id, kode, id);
    res.set({
      'Content-Type': berkas.mime,
      'Content-Disposition': `inline; filename="berkas-${berkas.id}"`,
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff',
    });
    res.send(berkas.buffer);
  } catch (err) {
    next(err);
  }
}

/** PATCH /api/v1/pengajuan/:kode/batal */
export async function patchBatal(req, res, next) {
  try {
    res.json(await batalkanPengajuan(req.user.id, req.validated.params.kode));
  } catch (err) {
    next(err);
  }
}
