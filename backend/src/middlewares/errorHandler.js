import multer from 'multer';
import { AppError } from '../utils/AppError.js';

export function notFound(req, _res, next) {
  next(AppError.notFound(`Alamat ${req.method} ${req.originalUrl} tidak tersedia.`));
}

// Format galat seragam (NFR-15):
// { "error": { "code": "...", "message": "...", "details": [...] } }
export function errorHandler(err, _req, res, _next) {
  if (err instanceof multer.MulterError) {
    const message =
      {
        LIMIT_FILE_SIZE: 'Ukuran berkas maksimal 2 MB.',
        LIMIT_UNEXPECTED_FILE: 'Jumlah berkas melebihi batas.',
      }[err.code] ?? 'Unggah berkas gagal.';
    return res.status(400).json({ error: { code: 'BERKAS_TIDAK_VALID', message } });
  }

  if (err instanceof AppError) {
    return res.status(err.status).json({
      error: { code: err.code, message: err.message, details: err.details },
    });
  }

  console.error(err);
  return res.status(500).json({
    error: { code: 'KESALAHAN_SERVER', message: 'Terjadi kesalahan pada server. Coba lagi.' },
  });
}
