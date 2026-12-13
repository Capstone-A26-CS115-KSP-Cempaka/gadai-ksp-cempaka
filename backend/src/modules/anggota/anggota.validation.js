import Joi from 'joi';

// Skema Joi modul anggota (FR-42). Penanggung jawab: Daniel.

export const idParams = Joi.object({
  id: Joi.number().integer().positive().required().messages({
    '*': 'ID anggota tidak valid.',
  }),
});

export const daftarQuery = Joi.object({
  status_akun: Joi.string()
    .valid('menunggu', 'aktif', 'nonaktif', 'ditolak')
    .default('menunggu')
    .messages({
      '*': 'status_akun harus menunggu, aktif, nonaktif, atau ditolak.',
    }),
  // Cari nama, kode anggota, atau kode pendaftaran (DF-…).
  cari: Joi.string().trim().max(100).allow(''),
  // Urut tanggal daftar; bawaan terlama dulu (antrean verifikasi).
  urut: Joi.string().valid('terlama', 'terbaru').default('terlama'),
  // Per halaman (aturan sama dengan GET /pemantauan/lelang). Tanpa `page` = semua (pemakai lama).
  page: Joi.number().integer().min(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

// Riwayat di profil anggota, 20 per halaman (sama dengan Pemantauan).
export const riwayatQuery = Joi.object({
  jenis: Joi.string().valid('gadai', 'pengajuan', 'pembayaran').default('gadai'),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

export const verifikasiBody = Joi.object({
  aksi: Joi.string().valid('terima', 'tolak').required().messages({
    '*': 'Aksi harus terima atau tolak.',
  }),
  // Alasan wajib bila ditolak; diabaikan bila diterima.
  alasan: Joi.when('aksi', {
    is: 'tolak',
    then: Joi.string().trim().min(5).max(200).required(),
    otherwise: Joi.any().strip(),
  }).messages({ '*': 'Alasan penolakan wajib diisi, 5–200 karakter.' }),
});

// BR-14: Aktif ↔ Nonaktif oleh pengurus; alasan wajib supaya jejak auditnya jelas.
export const statusBody = Joi.object({
  status_akun: Joi.string().valid('aktif', 'nonaktif').required().messages({
    '*': 'Status akun harus aktif atau nonaktif.',
  }),
  alasan: Joi.string().trim().min(5).max(200).required().messages({
    '*': 'Alasan perubahan status wajib diisi, 5–200 karakter.',
  }),
});
