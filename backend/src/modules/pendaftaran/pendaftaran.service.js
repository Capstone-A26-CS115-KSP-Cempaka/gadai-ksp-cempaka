import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { encryptBuffer, hashNik } from '../../utils/crypto.js';
import { jenisBerkas } from '../../utils/jenisBerkas.js';
import { awalanKode, kodeBerikutnya } from '../../utils/kodeDokumen.js';

/**
 * Logika pendaftaran anggota baru (FR-41, FR-43, BR-10, BR-14).
 * Modul: pendaftaran · Penanggung jawab: Hafizh
 */

/**
 * NIK tersamar untuk ditampilkan: 4 digit awal + 8 bintang + 4 digit akhir (FR-43).
 * @param {string} nik 16 digit
 * @returns {string} mis. '3201********0007'
 */
export function samarkanNik(nik) {
  return `${nik.slice(0, 4)}********${nik.slice(12)}`;
}

/**
 * Menyimpan pendaftaran anggota baru berstatus Menunggu verifikasi.
 * Semua tulisan dalam satu transaksi basis data (NFR-07): Pengguna, Berkas KTP, Anggota.
 *
 * @param {object} data body yang sudah lolos validasi Joi
 *   ({ nama_sesuai_ktp, nik, alamat, nomor_telepon, username, password, setuju })
 * @param {{ buffer: Buffer, size: number }} ktp foto KTP JPG/PNG yang sudah dicek isinya
 * @returns {Promise<{ kode: string, status: 'menunggu' }>} kode DF-YYMM-NNNN
 * @throws {AppError} 409 KONFLIK bila NIK atau username sudah terdaftar
 */
export async function daftarAnggota(data, ktp) {
  // NIK hanya disimpan sebagai HMAC 32 byte, tidak pernah teks asli (FR-43).
  const nikHmac = Buffer.from(hashNik(data.nik), 'hex');
  const passwordHash = await bcrypt.hash(data.password, 10);

  try {
    return await prisma.$transaction(async (tx) => {
      if (await tx.pengguna.findUnique({ where: { username: data.username } })) {
        throw AppError.conflict('Nama pengguna sudah dipakai. Pilih nama lain.');
      }
      // Semua NIK yang sudah ada ditolak, termasuk yang pernah ditolak verifikasinya
      // (aturan daftar ulang belum diputuskan tim).
      if (await tx.anggota.findUnique({ where: { nik_hmac: nikHmac } })) {
        throw AppError.conflict('NIK sudah terdaftar.');
      }

      const awalan = awalanKode('DF');
      const terakhir = await tx.anggota.findFirst({
        where: { kode_pendaftaran: { startsWith: awalan } },
        orderBy: { kode_pendaftaran: 'desc' },
        select: { kode_pendaftaran: true },
      });
      const kode = kodeBerikutnya(awalan, terakhir?.kode_pendaftaran ?? null);

      const pengguna = await tx.pengguna.create({
        data: { username: data.username, password_hash: passwordHash, peran: 'anggota' },
      });
      // Berkas dibuat sebelum Anggota supaya ktp_berkas_id tidak pernah NULL
      // (kolom itu UNIQUE biasa, SQL Server hanya mengizinkan satu NULL).
      // entitas_id diisi setelah id Anggota diketahui.
      const berkas = await tx.berkas.create({
        data: {
          entitas: 'ktp',
          entitas_id: 0,
          nama_acak: crypto.randomBytes(16).toString('hex'),
          mime: jenisBerkas(ktp.buffer),
          ukuran: ktp.size,
          isi: encryptBuffer(ktp.buffer), // AES-256-GCM (FR-43)
          sha256: crypto.createHash('sha256').update(ktp.buffer).digest('hex'),
        },
      });
      const anggota = await tx.anggota.create({
        data: {
          pengguna_id: pengguna.id,
          kode_pendaftaran: kode,
          nama_sesuai_ktp: data.nama_sesuai_ktp,
          alamat: data.alamat,
          nomor_telepon: data.nomor_telepon,
          nik_hmac: nikHmac,
          nik_tersamar: samarkanNik(data.nik),
          ktp_berkas_id: berkas.id,
          status_akun: 'menunggu',
        },
      });
      await tx.berkas.update({ where: { id: berkas.id }, data: { entitas_id: anggota.id } });

      return { kode, status: 'menunggu' };
    });
  } catch (err) {
    // shortcut: dua pendaftaran di detik yang sama bisa berebut nomor DF atau username yang sama;
    // pelanggaran UNIQUE dibalas 409 agar pengguna mengirim ulang. Ganti dengan sequence bila ramai.
    if (err.code === 'P2002') {
      throw AppError.conflict('Data sudah terdaftar atau sedang diproses. Coba kirim ulang.');
    }
    throw err;
  }
}
