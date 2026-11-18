/**
 * Logika pendaftaran anggota baru (FR-41, FR-43, BR-10, BR-14).
 * Modul: pendaftaran · Penanggung jawab: Hafizh
 */

/**
 * Menyimpan pendaftaran anggota baru berstatus Menunggu verifikasi.
 *
 * @param {object} data body yang sudah lolos validasi Joi
 *   ({ nama_sesuai_ktp, nik, alamat, nomor_telepon, username, password, setuju })
 * @param {{ buffer: Buffer, size: number, mimetype: string }} ktp foto KTP JPG/PNG yang sudah dicek isinya
 * @returns {Promise<{ kode: string, status: 'menunggu' }>} kode DF-YYMM-NNNN
 * @throws {AppError} 409 KONFLIK bila NIK atau username sudah terdaftar
 */
export async function daftarAnggota(_data, _ktp) {
  // TODO(menunggu Atfal): skema Prisma Pengguna, Anggota, dan Berkas belum ada.
  // Setelah skema siap, dalam satu prisma.$transaction (NFR-07):
  //   1. cek NIK lewat hashNik (FR-43) dan username; bila sudah ada -> AppError.conflict
  //   2. simpan foto KTP terenkripsi (encryptBuffer) ke Berkas, entitas 'ktp'
  //   3. buat Pengguna (password bcrypt, peran 'anggota') dan Anggota
  //      (status_akun 'menunggu', nik_hmac, nik_tersamar, kode_pendaftaran DF-YYMM-NNNN)
  throw new Error('Penyimpanan pendaftaran menunggu skema Prisma.');
}
