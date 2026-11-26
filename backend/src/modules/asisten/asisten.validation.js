import Joi from 'joi';

/** Skema Joi asisten anggota (FR-26, FR-27, FR-29). Modul: asisten · Penanggung jawab: Hafizh */

export const MAKS_PESAN = 500;

export const chatBody = Joi.object({
  sesi_id: Joi.string()
    .guid({ version: 'uuidv4' })
    .required()
    .messages({ '*': 'Sesi obrolan tidak valid. Muat ulang halaman.' }),
  pesan: Joi.string()
    .trim()
    .min(1)
    .max(MAKS_PESAN)
    .required()
    .messages({ '*': `Tulis pertanyaan 1 sampai ${MAKS_PESAN} karakter.` }),
});

export const teruskanBody = Joi.object({
  percakapan_id: Joi.number()
    .integer()
    .positive()
    .required()
    .messages({ '*': 'Percakapan tidak valid.' }),
});
