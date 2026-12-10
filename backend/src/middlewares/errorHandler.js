import multer from 'multer';
import { AppError } from '../utils/AppError.js';

export function notFound(req, _res, next) {
  next(AppError.notFound(`Alamat ${req.method} ${req.originalUrl} tidak tersedia.`));
}

// Format galat seragam (NFR-15):
// { "error": { "code": "...", "message": "...", "details": [...] } }
// 500 hanya untuk galat yang tidak terduga; galat yang bisa ditebak dipetakan ke kodenya sendiri.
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

  // Body JSON rusak atau terlalu besar: kesalahan pengirim, bukan server.
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: { code: 'VALIDASI_GAGAL', message: 'Format data yang dikirim tidak valid.' },
    });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      error: { code: 'VALIDASI_GAGAL', message: 'Data yang dikirim terlalu besar.' },
    });
  }

  // Prisma: data ganda (unik) dan data yang sudah tidak ada.
  if (err.code === 'P2002') {
    return res
      .status(409)
      .json({ error: { code: 'KONFLIK', message: 'Data yang sama sudah ada.' } });
  }
  if (err.code === 'P2025') {
    return res
      .status(404)
      .json({ error: { code: 'TIDAK_DITEMUKAN', message: 'Data tidak ditemukan.' } });
  }

  console.error(err);
  return res.status(500).json({
    error: { code: 'KESALAHAN_SERVER', message: 'Terjadi kesalahan pada server. Coba lagi.' },
  });
}
