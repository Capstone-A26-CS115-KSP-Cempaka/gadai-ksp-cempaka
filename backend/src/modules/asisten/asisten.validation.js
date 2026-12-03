import Joi from 'joi';
import { MAKS_ISI, pesanBody } from '../eskalasi/eskalasi.validation.js';

export { pesanBody };

/** Skema Joi asisten anggota (FR-26, FR-27, FR-29). Modul: asisten · Penanggung jawab: Hafizh */

export const MAKS_PESAN = 500;
/** Foto lampiran paling banyak per pertanyaan; lebih dari ini ditolak multer (400). */
export const MAKS_FOTO = 2;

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

// Dari jawaban asisten (percakapan_id) atau pesan sendiri (asisten sibuk / tombol umum).
export const teruskanBody = Joi.object({
  percakapan_id: Joi.number().integer().positive().messages({ '*': 'Percakapan tidak valid.' }),
  pesan: Joi.string()
    .trim()
    .min(1)
    .max(MAKS_ISI)
    .messages({ '*': `Tulis pesan 1 sampai ${MAKS_ISI} karakter.` }),
})
  .or('percakapan_id', 'pesan')
  .messages({ 'object.missing': 'Tulis pesan untuk Pengurus.' });
