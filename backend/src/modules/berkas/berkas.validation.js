import Joi from 'joi';

export const idParams = Joi.object({
  id: Joi.number().integer().positive().required().messages({
    '*': 'ID berkas tidak valid.',
  }),
});
