import { AppError } from '../../utils/AppError.js';
import { jenisBerkas } from '../../utils/jenisBerkas.js';
import { daftarAnggota } from './pendaftaran.service.js';

/**
 * Controller pendaftaran anggota (FR-41).
 * Modul: pendaftaran · Penanggung jawab: Hafizh
 */

const KTP_DIIZINKAN = ['image/jpeg', 'image/png'];

/**
 * POST /api/v1/pendaftaran: memeriksa foto KTP lalu meneruskan ke service.
 * Body sudah divalidasi Joi di route; berkas dari Multer ada di req.file.
 *
 * @returns 201 { kode, status: 'menunggu' }
 * @throws {AppError} 400 VALIDASI_GAGAL bila foto KTP tidak ada;
 *   415 BERKAS_TIDAK_VALID bila isi berkas bukan JPG/PNG (KTP tidak boleh PDF)
 */
export async function postPendaftaran(req, res, next) {
  try {
    if (!req.file) {
      throw AppError.badRequest('Data yang dikirim belum sesuai.', [
        { field: 'ktp', message: 'Foto KTP wajib diunggah.' },
      ]);
    }
    // Isi berkas dicek dari byte awalnya, karena tipe dari browser bisa dipalsukan.
    if (!KTP_DIIZINKAN.includes(jenisBerkas(req.file.buffer))) {
      throw new AppError(
        415,
        'BERKAS_TIDAK_VALID',
        'Foto lebih dari 2 MB atau bukan JPG/PNG. Pilih foto lain.',
      );
    }
    const hasil = await daftarAnggota(req.body, req.file);
    res.status(201).json(hasil);
  } catch (err) {
    next(err);
  }
}
