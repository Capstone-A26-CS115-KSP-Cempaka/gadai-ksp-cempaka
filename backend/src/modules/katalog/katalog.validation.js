import Joi from 'joi';

/**
 * Skema Joi modul katalog (FR-04, FR-07).
 * Modul: katalog · Penanggung jawab: Hafizh
 */

const id = (pesan) =>
  Joi.number().integer().positive().messages({ '*': pesan, 'any.required': pesan });

export const estimasiQuery = Joi.object({
  merek_id: id('Pilih merek barang.').required(),
  model_id: id('Model barang tidak valid.'),
  // Batas atas dicek tiap permintaan, bukan sekali saat server menyala (BR-21).
  tahun: Joi.number()
    .integer()
    .min(1990)
    .custom((v, helpers) => (v <= new Date().getFullYear() ? v : helpers.error('number.max')))
    .messages({ '*': 'Tahun harus 4 digit, mulai 1990 sampai tahun ini.' }),
  // Satuan unit wajib bulat (dicek di service, karena butuh jenis barang); emas boleh 1 desimal (BR-15).
  jumlah: Joi.number()
    .positive()
    .max(1000)
    .custom((v, helpers) =>
      Math.abs(v * 10 - Math.round(v * 10)) < 1e-9 ? v : helpers.error('number.base'),
    )
    .required()
    .messages({ '*': 'Jumlah minimal 1 (emas boleh desimal 0,1 gram).' }),
});
