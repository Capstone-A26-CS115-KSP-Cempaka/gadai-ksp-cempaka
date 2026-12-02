import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { prisma } from '../../lib/prisma.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';

const MAKS_GAGAL_LOGIN = 5;
const DURASI_KUNCI_MS = 15 * 60 * 1000; // 15 menit

export async function loginPengguna({ username, password }, ip = '') {
  const pengguna = await prisma.pengguna.findUnique({
    where: { username },
    select: {
      id: true,
      username: true,
      password_hash: true,
      peran: true,
      gagal_login: true,
      terkunci_sampai: true,
      anggota: {
        select: { status_akun: true },
      },
    },
  });

  if (!pengguna) {
    throw AppError.unauthorized('Nama pengguna atau kata sandi salah.');
  }

  const sekarang = new Date();
  if (pengguna.terkunci_sampai && pengguna.terkunci_sampai > sekarang) {
    const sisaMenit = Math.ceil((pengguna.terkunci_sampai.getTime() - sekarang.getTime()) / 60000);
    throw new AppError(
      429,
      'TERLALU_BANYAK',
      `Akun terkunci sementara karena 5x salah kata sandi. Coba lagi dalam ${sisaMenit} menit.`,
    );
  }

  const sandiCocok = await bcrypt.compare(password, pengguna.password_hash);
  if (!sandiCocok) {
    const kunciLewat = Boolean(pengguna.terkunci_sampai && pengguna.terkunci_sampai <= sekarang);
    const gagalBaru = (kunciLewat ? 0 : (pengguna.gagal_login ?? 0)) + 1;
    const terkunci = gagalBaru >= MAKS_GAGAL_LOGIN;

    await prisma.pengguna.update({
      where: { id: pengguna.id },
      data: {
        gagal_login: gagalBaru,
        terkunci_sampai: terkunci ? new Date(sekarang.getTime() + DURASI_KUNCI_MS) : null,
      },
    });

    if (terkunci) {
      throw new AppError(
        429,
        'TERLALU_BANYAK',
        'Kata sandi salah 5 kali. Akun dikunci selama 15 menit.',
      );
    }

    throw AppError.unauthorized('Nama pengguna atau kata sandi salah.');
  }

  if (pengguna.gagal_login > 0 || pengguna.terkunci_sampai !== null) {
    await prisma.pengguna.update({
      where: { id: pengguna.id },
      data: { gagal_login: 0, terkunci_sampai: null },
    });
  }

  // Jejak login (FR-31): dipakai "Login terakhir" & jejak audit di halaman Akun pengurus.
  await prisma.jejakAudit.create({
    data: {
      entitas: 'Pengguna',
      entitas_id: pengguna.id,
      aksi: 'login',
      pelaku_id: pengguna.id,
      ip,
    },
  });

  const status_akun =
    pengguna.peran === 'anggota' ? (pengguna.anggota?.status_akun ?? 'menunggu') : 'aktif';

  const token = jwt.sign({ id: pengguna.id, peran: pengguna.peran, status_akun }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });

  return {
    token,
    peran: pengguna.peran,
    status_akun,
  };
}

export async function profilSaya(penggunaId) {
  const pengguna = await prisma.pengguna.findUnique({
    where: { id: penggunaId },
    select: {
      id: true,
      username: true,
      peran: true,
      anggota: {
        select: {
          id: true,
          kode_anggota: true,
          kode_pendaftaran: true,
          nama_sesuai_ktp: true,
          status_akun: true,
          alasan_tolak: true,
          // Untuk halaman Profil anggota (A14); NIK hanya versi tersamar.
          nik_tersamar: true,
          alamat: true,
          nomor_telepon: true,
          diverifikasi_pada: true,
          dibuat_pada: true,
        },
      },
    },
  });

  if (!pengguna) throw AppError.notFound('Pengguna tidak ditemukan.');

  return {
    id: pengguna.id,
    username: pengguna.username,
    peran: pengguna.peran,
    status_akun:
      pengguna.peran === 'anggota' ? (pengguna.anggota?.status_akun ?? 'menunggu') : 'aktif',
    anggota: pengguna.anggota ?? null,
  };
}

export async function ubahKataSandi(penggunaId, { kata_sandi_lama, kata_sandi_baru }) {
  const pengguna = await prisma.pengguna.findUnique({
    where: { id: penggunaId },
    select: { id: true, password_hash: true },
  });

  if (!pengguna) throw AppError.notFound('Pengguna tidak ditemukan.');

  const cocok = await bcrypt.compare(kata_sandi_lama, pengguna.password_hash);
  if (!cocok) {
    throw AppError.badRequest('Kata sandi lama tidak sesuai.', [
      { field: 'kata_sandi_lama', message: 'Kata sandi lama tidak sesuai.' },
    ]);
  }

  const passwordHash = await bcrypt.hash(kata_sandi_baru, 10);
  await prisma.pengguna.update({
    where: { id: penggunaId },
    data: { password_hash: passwordHash },
  });

  return { message: 'Kata sandi berhasil diperbarui.' };
}
