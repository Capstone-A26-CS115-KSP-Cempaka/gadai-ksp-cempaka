import multer from 'multer';
import { AppError } from '../utils/AppError.js';

const MAX_SIZE = 2 * 1024 * 1024; // 2 MB per berkas
const GAMBAR = ['image/jpeg', 'image/png'];
const GAMBAR_PDF = [...GAMBAR, 'application/pdf'];

/** Dokumen pendukung dan bukti transfer boleh PDF; foto barang, KTP, dan foto asisten gambar saja. */
const PESAN_TIPE = {
  dokumen: 'Dokumen harus JPG, PNG, atau PDF.',
  ktp: 'Foto KTP harus JPG atau PNG.',
  gambar: 'Bukti transfer harus JPG, PNG, atau PDF.',
  foto: 'Foto harus JPG atau PNG.',
};

/** Tipe berkas yang diizinkan per kolom upload. */
export function tipeDiizinkan(field) {
  return field === 'dokumen' || field === 'gambar' ? GAMBAR_PDF : GAMBAR;
}

/**
 * Galat berkas seragam (BERKAS_TIDAK_VALID) dengan nama kolomnya, dipakai multer dan cek byte awal.
 * @param {number} status 400 ukuran/jumlah, 415 tipe
 * @param {string} field
 * @param {string} message
 */
export function galatBerkas(status, field, message) {
  return new AppError(status, 'BERKAS_TIDAK_VALID', message, [{ field, message }]);
}

/** 415 untuk berkas yang tipenya tidak diizinkan di kolom itu. */
export function galatTipe(field) {
  return galatBerkas(415, field, PESAN_TIPE[field] ?? PESAN_TIPE.foto);
}

// Berkas disimpan di memori (bukan folder publik), lalu dienkripsi/simpan ke DB.
const dasar = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIZE },
  fileFilter: (_req, file, cb) => {
    if (tipeDiizinkan(file.fieldname).includes(file.mimetype)) return cb(null, true);
    return cb(galatTipe(file.fieldname));
  },
});

/** Galat multer diubah ke format seragam; jumlah berlebih memakai pesan per rute bila ada. */
function bungkus(mw, pesanJumlah = {}) {
  return (req, res, next) =>
    mw(req, res, (err) => {
      if (!(err instanceof multer.MulterError)) return next(err);
      const field = err.field ?? 'berkas';
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(galatBerkas(400, field, 'Ukuran berkas maksimal 2 MB.'));
      }
      if (err.code === 'LIMIT_UNEXPECTED_FILE') {
        return next(galatBerkas(400, field, pesanJumlah[field] ?? 'Jumlah berkas melebihi batas.'));
      }
      return next(galatBerkas(400, field, 'Unggah berkas gagal.'));
    });
}

export const upload = {
  single: (field) => bungkus(dasar.single(field)),
  /** @param {string} [pesanLebih] pesan bila jumlah berkas melebihi maks */
  array: (field, maks, pesanLebih) => bungkus(dasar.array(field, maks), { [field]: pesanLebih }),
  /** @param {Record<string,string>} [pesanLebih] pesan per kolom bila jumlah berkas melebihi maks */
  fields: (daftar, pesanLebih) => bungkus(dasar.fields(daftar), pesanLebih),
};
