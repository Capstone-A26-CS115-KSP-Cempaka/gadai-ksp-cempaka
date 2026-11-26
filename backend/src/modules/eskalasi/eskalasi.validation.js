import Joi from 'joi';

/** Skema Joi eskalasi keluhan (FR-29). Modul: eskalasi · Penanggung jawab: Hafizh */

export const daftarQuery = Joi.object({
  status: Joi.string()
    .valid('baru', 'ditindaklanjuti')
    .default('baru')
    .messages({ '*': 'Status baru atau ditindaklanjuti.' }),
});

export const idParams = Joi.object({
  id: Joi.number().integer().positive().required().messages({ '*': 'Keluhan tidak valid.' }),
});

// Keluhan tidak bisa dikembalikan menjadi baru.
export const statusBody = Joi.object({
  status: Joi.string()
    .valid('ditindaklanjuti')
    .required()
    .messages({ '*': 'Status harus ditindaklanjuti.' }),
});
