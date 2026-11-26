import Joi from 'joi';

export const transaksiPemantauanQuery = Joi.object({
  status: Joi.string()
    .valid('semua', 'gadai_aktif', 'menunggak', 'ditebus', 'dilelang')
    .default('semua'),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});