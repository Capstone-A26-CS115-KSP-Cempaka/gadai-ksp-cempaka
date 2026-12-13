import Joi from 'joi';

/** Skema Joi Pesan Anggota (FR-29). Modul: eskalasi · Penanggung jawab: Hafizh (sesi obrolan: Daniel) */

export const MAKS_ISI = 1000;

export const daftarQuery = Joi.object({
  status: Joi.string()
    .valid('terbuka', 'selesai')
    .default('terbuka')
    .messages({ '*': 'Status terbuka atau selesai.' }),
  page: Joi.number().integer().min(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

export const idParams = Joi.object({
  id: Joi.number().integer().positive().required().messages({ '*': 'Sesi pesan tidak valid.' }),
});

// Sesi tidak bisa dibuka kembali; anggota membuka sesi baru dari asisten.
export const statusBody = Joi.object({
  status: Joi.string().valid('selesai').required().messages({ '*': 'Status harus selesai.' }),
});

export const pesanBody = Joi.object({
  isi: Joi.string()
    .trim()
    .min(1)
    .max(MAKS_ISI)
    .required()
    .messages({ '*': `Tulis pesan 1 sampai ${MAKS_ISI} karakter.` }),
});
