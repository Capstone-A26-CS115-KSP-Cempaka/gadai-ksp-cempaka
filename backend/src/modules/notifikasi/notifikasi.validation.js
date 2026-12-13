import Joi from 'joi';

/** Skema Joi modul notifikasi. Penanggung jawab: Hafizh. */
export const idParams = Joi.object({
  id: Joi.number().integer().positive().required().messages({ '*': 'Notifikasi tidak valid.' }),
});

export const daftarQuery = Joi.object({
  tab: Joi.string().valid('semua', 'pengajuan', 'gadai', 'pendaftaran').default('semua'),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});
