import Joi from 'joi';

// Skema Joi modul anggota (FR-42). Penanggung jawab: Daniel.

export const idParams = Joi.object({
  id: Joi.number().integer().positive().required().messages({
    '*': 'ID anggota tidak valid.',
  }),
});

export const daftarQuery = Joi.object({
  status_akun: Joi.string().valid('menunggu', 'aktif', 'ditolak').default('menunggu').messages({
    '*': 'status_akun harus menunggu, aktif, atau ditolak.',
  }),
  // Cari satu anggota dari kodenya (gadai langsung, FR-06); bila diisi, status_akun diabaikan.
  kode: Joi.string().trim().uppercase().max(20).messages({ '*': 'Kode anggota tidak valid.' }),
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
