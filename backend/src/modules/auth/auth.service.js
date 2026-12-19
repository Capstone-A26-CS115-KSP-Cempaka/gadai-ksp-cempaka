import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { prisma } from '../../lib/prisma.js';
import { env } from '../../config/env.js';
import { AppError } from '../../utils/AppError.js';
import { decryptBuffer } from '../../utils/crypto.js';

const MAKS_GAGAL_LOGIN = 5;
const DURASI_KUNCI_MS = 15 * 60 * 1000; // 15 menit

/**
 * Hitungan salah sandi per (username, IP). Kunci per akun saja membuat siapa pun bisa mengunci akun
 * orang lain dari perangkatnya; kunci per IP saja bisa diakali dengan ganti perangkat. Dengan gabungan
 * keduanya penebak terkunci 15 menit, sedangkan pemilik akun tetap bisa masuk dari jaringan lain.
 * shortcut: disimpan di memori server, jadi hilang saat restart dan tidak dibagi antar-instance;
 * pindahkan ke tabel bila backend dijalankan lebih dari satu instance.
 * @type {Map<string, { gagal: number, kunciSampai: number, terakhir: number }>}
 */
const gagalLogin = new Map();
const MAKS_ENTRI = 5000;

/** Dipakai tes untuk mengosongkan hitungan antar kasus. */
export function resetKunciLogin() {
  gagalLogin.clear();
}

function buangLama(kini) {
  if (gagalLogin.size < MAKS_ENTRI) return;
  for (const [k, v] of gagalLogin) {
    if (kini - v.terakhir > DURASI_KUNCI_MS && v.kunciSampai <= kini) gagalLogin.delete(k);
  }
}

function sisaMenit(sampai, kini) {
  return Math.max(1, Math.ceil((sampai - kini) / 60000));
}

export async function loginPengguna({ username, password }, ip = '') {
  const kunci = `${username.toLowerCase()}|${ip}`;
  const kini = Date.now();
  const catatan = gagalLogin.get(kunci);
  if (catatan && catatan.kunciSampai > kini) {
    throw new AppError(
      429,
      'TERLALU_BANYAK',
      `Akun terkunci sementara di perangkat ini karena 5x salah kata sandi. Coba lagi dalam ${sisaMenit(catatan.kunciSampai, kini)} menit.`,
    );
  }

  const pengguna = await prisma.pengguna.findUnique({
    where: { username },
    select: {
      id: true,
      username: true,
      password_hash: true,
      peran: true,
      anggota: {
        select: { status_akun: true },
      },
    },
  });

  // Username tidak dikenal ikut dihitung supaya tebakan nama pengguna juga dibatasi.
  const sandiCocok = pengguna ? await bcrypt.compare(password, pengguna.password_hash) : false;
  if (!sandiCocok) {
    const gagal = (catatan && catatan.kunciSampai === 0 ? catatan.gagal : 0) + 1;
    const terkunci = gagal >= MAKS_GAGAL_LOGIN;
    buangLama(kini);
    gagalLogin.set(kunci, {
      gagal: terkunci ? 0 : gagal,
      kunciSampai: terkunci ? kini + DURASI_KUNCI_MS : 0,
      terakhir: kini,
    });
    if (terkunci) {
      throw new AppError(
        429,
        'TERLALU_BANYAK',
        'Kata sandi salah 5 kali. Akun dikunci di perangkat ini selama 15 menit.',
      );
    }
    throw AppError.unauthorized('Nama pengguna atau kata sandi salah.');
  }

  gagalLogin.delete(kunci);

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
          pin_hash: true,
          nik_terenkripsi: true,
        },
      },
    },
  });

  if (!pengguna) throw AppError.notFound('Pengguna tidak ditemukan.');

  // Hash PIN dan NIK terenkripsi tidak pernah dikirim; cukup tanda apakah NIK bisa dibuka.
  const { pin_hash, nik_terenkripsi, ...anggota } = pengguna.anggota ?? {};
  return {
    id: pengguna.id,
    username: pengguna.username,
    peran: pengguna.peran,
    status_akun:
      pengguna.peran === 'anggota' ? (pengguna.anggota?.status_akun ?? 'menunggu') : 'aktif',
    anggota: pengguna.anggota
      ? { ...anggota, ada_pin: Boolean(pin_hash && nik_terenkripsi) }
      : null,
  };
}

const MAKS_GAGAL_PIN = 3;

/**
 * Membuka NIK lengkap anggota setelah PIN 6 digit benar (Figma SA-61).
 * 3x PIN salah berturut-turut → dikunci 15 menit (SA-61c). Kunci disimpan di tabel,
 * jadi tetap berlaku walau server restart atau ganti perangkat.
 *
 * Jatah percobaan diambil dulu lewat satu UPDATE bersyarat (pin_gagal < 3) sebelum PIN dicek,
 * jadi permintaan yang masuk bersamaan tidak bisa membaca hitungan lama: paling banyak 3 PIN
 * yang sempat dicek, sisanya langsung ditolak.
 * @returns {Promise<{ nik: string }>}
 * @throws {AppError} 409 PIN_BELUM_ADA; 400 VALIDASI_GAGAL bila PIN salah;
 *   429 PIN_DIKUNCI dengan details[0].terkunci_sampai (ISO) untuk hitung mundur
 */
export async function lihatNik(penggunaId, pin, ip = '') {
  const a = await prisma.anggota.findUnique({
    where: { pengguna_id: penggunaId },
    select: { id: true, pin_hash: true, nik_terenkripsi: true },
  });
  if (!a?.pin_hash || !a.nik_terenkripsi) {
    throw new AppError(
      409,
      'PIN_BELUM_ADA',
      'PIN belum dibuat. Atur PIN di kantor koperasi dengan membawa KTP asli.',
    );
  }

  const kini = new Date();
  const dikunci = (sampai) =>
    new AppError(
      429,
      'PIN_DIKUNCI',
      `PIN salah ${MAKS_GAGAL_PIN} kali berturut-turut. Coba lagi dalam ${sisaMenit(sampai.getTime(), kini.getTime())} menit.`,
      [{ field: 'pin', terkunci_sampai: sampai.toISOString() }],
    );
  // Pasang kunci bila jatah habis dan belum terkunci, lalu kirim waktu bukanya.
  const kunciSekarang = async () => {
    await prisma.anggota.updateMany({
      where: { id: a.id, pin_terkunci_sampai: null, pin_gagal: { gte: MAKS_GAGAL_PIN } },
      data: { pin_terkunci_sampai: new Date(kini.getTime() + DURASI_KUNCI_MS) },
    });
    const { pin_terkunci_sampai } = await prisma.anggota.findUnique({
      where: { id: a.id },
      select: { pin_terkunci_sampai: true },
    });
    return dikunci(pin_terkunci_sampai ?? new Date(kini.getTime() + DURASI_KUNCI_MS));
  };

  // Kunci yang sudah lewat dibuka dan hitungan mulai dari nol.
  await prisma.anggota.updateMany({
    where: { id: a.id, pin_terkunci_sampai: { lte: kini } },
    data: { pin_gagal: 0, pin_terkunci_sampai: null },
  });
  const jatah = await prisma.anggota.updateMany({
    where: { id: a.id, pin_terkunci_sampai: null, pin_gagal: { lt: MAKS_GAGAL_PIN } },
    data: { pin_gagal: { increment: 1 } },
  });
  if (jatah.count === 0) throw await kunciSekarang();

  if (await bcrypt.compare(pin, a.pin_hash)) {
    await prisma.anggota.updateMany({
      where: { id: a.id },
      data: { pin_gagal: 0, pin_terkunci_sampai: null },
    });
    // Setiap NIK dibuka dicatat, supaya akses data pribadi bisa ditelusuri.
    await prisma.jejakAudit.create({
      data: { entitas: 'Anggota', entitas_id: a.id, aksi: 'lihat_nik', pelaku_id: penggunaId, ip },
    });
    return { nik: decryptBuffer(a.nik_terenkripsi).toString('utf8') };
  }

  const { pin_gagal } = await prisma.anggota.findUnique({
    where: { id: a.id },
    select: { pin_gagal: true },
  });
  if (pin_gagal >= MAKS_GAGAL_PIN) throw await kunciSekarang();
  throw AppError.badRequest('PIN salah.', [
    { field: 'pin', message: `PIN salah. Sisa ${MAKS_GAGAL_PIN - pin_gagal} kali percobaan.` },
  ]);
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
