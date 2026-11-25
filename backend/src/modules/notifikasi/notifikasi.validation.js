import Joi from 'joi';

/** Skema Joi modul notifikasi. Penanggung jawab: Hafizh. */
export const idParams = Joi.object({
  id: Joi.number().integer().positive().required().messages({ '*': 'Notifikasi tidak valid.' }),
});
