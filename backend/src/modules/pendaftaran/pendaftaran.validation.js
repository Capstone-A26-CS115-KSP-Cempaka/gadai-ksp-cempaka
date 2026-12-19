import Joi from 'joi';

/**
 * Skema Joi untuk body POST /api/v1/pendaftaran (FR-41, BR-10).
 * Modul: pendaftaran · Penanggung jawab: Hafizh
 *
 * Aturan yang sama dipakai di formulir front-end, supaya pesan galat konsisten.
 * Setiap kolom punya satu pesan berbahasa Indonesia yang langsung ditampilkan
 * di bawah kolomnya (format galat seragam, NFR-15).
 */

// Satu pesan untuk semua jenis kegagalan kolom (kosong, salah pola, terlalu pendek/panjang).
const pesan = (teks) => ({
  'any.required': teks,
  'any.only': teks,
  'boolean.base': teks,
  'string.base': teks,
  'string.empty': teks,
  'string.min': teks,
  'string.max': teks,
  'string.pattern.base': teks,
});

export const pendaftaranBody = Joi.object({
  // Batas 100 karakter mengikuti kolom Anggota.nama_sesuai_ktp.
  nama_sesuai_ktp: Joi.string()
    .trim()
    .max(100)
    .required()
    .messages(pesan('Nama sesuai KTP wajib diisi, maksimal 100 karakter.')),

  // Tepat 16 digit angka (FR-41). Disimpan sebagai HMAC dan AES-256-GCM, tidak pernah teks biasa (FR-43).
  nik: Joi.string()
    .pattern(/^\d{16}$/)
    .required()
    .messages(pesan('NIK harus 16 digit angka.')),

  // Wajib 10–200 karakter; 200 = panjang kolom Anggota.alamat (keputusan PIC 18 Nov).
  alamat: Joi.string()
    .trim()
    .min(10)
    .max(200)
    .required()
    .messages(pesan('Alamat wajib diisi, 10–200 karakter.')),

  // Spasi dan tanda hubung dibuang dulu ("0812 3456 7890" -> "081234567890"),
  // lalu wajib diawali 08 dengan total 10–13 digit (keputusan PIC 18 Nov).
  nomor_telepon: Joi.string()
    .replace(/[\s-]/g, '')
    .pattern(/^08\d{8,11}$/)
    .required()
    .messages(pesan('Nomor HP harus diawali 08, 10–13 digit.')),

  // Dokumen belum mengatur format username; dipakai 3–50 karakter (batas kolom
  // Pengguna.username) berisi huruf, angka, titik, atau garis bawah, sesuai contoh
  // "dewi.anggraini" di desain.
  username: Joi.string()
    .pattern(/^[A-Za-z0-9._]{3,50}$/)
    .required()
    .messages(pesan('Nama pengguna 3–50 karakter: huruf, angka, titik, atau garis bawah.')),

  // Minimal 8 karakter. Maksimal 72 karena bcrypt hanya membaca 72 byte pertama.
  password: Joi.string()
    .min(8)
    .max(72)
    .required()
    .messages(pesan('Kata sandi minimal 8 karakter, maksimal 72.')),

  // PIN 6 digit untuk membuka NIK lengkap di Profil (Figma SA-03b). Disimpan sebagai bcrypt.
  pin: Joi.string()
    .pattern(/^\d{6}$/)
    .required()
    .messages(pesan('PIN harus 6 digit angka.')),

  // Persetujuan penggunaan data wajib dicentang. Multipart mengirim teks "true".
  setuju: Joi.boolean()
    .valid(true)
    .required()
    .messages(pesan('Centang persetujuan penggunaan data.')),
});
