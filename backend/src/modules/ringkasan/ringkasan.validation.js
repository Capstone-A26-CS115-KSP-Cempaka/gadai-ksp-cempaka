import Joi from 'joi';

export const transaksiPemantauanQuery = Joi.object({
  status: Joi.string()
    .valid('semua', 'gadai_aktif', 'menunggak', 'ditebus', 'dilelang', 'terjual')
    .default('semua'),
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  // FR-11: cari kode/barang/anggota, saring jenis barang & rentang jatuh tempo (YYYY-MM-DD).
  cari: Joi.string().trim().max(100).allow(''),
  jenis_barang_id: Joi.number().integer().positive(),
  jatuh_tempo_dari: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/),
  jatuh_tempo_sampai: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/),
});
