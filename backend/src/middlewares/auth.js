import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

// Wajib login: membaca header "Authorization: Bearer <token>".
export function requireAuth(req, _res, next) {
  const header = req.headers.authorization ?? '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(AppError.unauthorized());

  try {
    req.user = jwt.verify(token, env.jwtSecret); // { id, peran, status_akun }
    return next();
  } catch {
    return next(AppError.unauthorized('Sesi berakhir. Silakan masuk kembali.'));
  }
}

// Batasi akses per peran: requireRole('pengurus'), requireRole('pengurus', 'pemilik')
export function requireRole(...peran) {
  return (req, _res, next) => {
    if (!req.user) return next(AppError.unauthorized());
    if (!peran.includes(req.user.peran)) return next(AppError.forbidden());
    return next();
  };
}

// Anggota yang belum diverifikasi ('menunggu' atau 'ditolak') dilarang masuk ke fitur gadai.
export function requireActiveMember(req, _res, next) {
  if (!req.user) return next(AppError.unauthorized());
  if (req.user.peran === 'anggota' && req.user.status_akun !== 'aktif') {
    return next(
      AppError.forbidden('Akun Anda belum diverifikasi Pengurus. Fitur gadai belum dapat diakses.'),
    );
  }
  return next();
}

// Alias penamaan sesuai kartu tugas ClickUp
export const cekLogin = requireAuth;
export const cekPeran = requireRole;
