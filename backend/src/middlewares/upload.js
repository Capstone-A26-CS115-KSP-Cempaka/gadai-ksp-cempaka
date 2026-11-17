import multer from 'multer';
import { AppError } from '../utils/AppError.js';

const MAX_SIZE = 2 * 1024 * 1024; // 2 MB per berkas
const ALLOWED = ['image/jpeg', 'image/png', 'application/pdf'];

// Berkas disimpan di memori (bukan folder publik), lalu dienkripsi/simpan ke DB.
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_SIZE },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED.includes(file.mimetype)) return cb(null, true);
    return cb(AppError.badRequest('Format berkas harus JPG, PNG, atau PDF.'));
  },
});
