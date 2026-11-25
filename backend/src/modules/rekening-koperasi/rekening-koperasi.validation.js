import Joi from 'joi';

/**
 * Skema Joi rekening tujuan transfer (FR-50, BR-27).
 * Modul: rekening-koperasi · Penanggung jawab: Daniel (tambah, ubah, hapus)
 */

const kolom = {
  nama_bank: Joi.string().trim().min(2).max(50),
  nomor_rekening: Joi.string()
    .trim()
    .pattern(/^\d{5,20}$/)
    .messages({ 'string.pattern.base': 'Nomor rekening hanya angka, 5–20 digit.' }),
  atas_nama: Joi.string().trim().min(2).max(100),
  aktif: Joi.boolean(),
};

export const idParams = Joi.object({ id: Joi.number().integer().positive().required() });

export const buatBody = Joi.object({
  ...kolom,
  nama_bank: kolom.nama_bank.required(),
  nomor_rekening: kolom.nomor_rekening.required(),
  atas_nama: kolom.atas_nama.required(),
});

// PUT boleh sebagian kolom, mis. { aktif: false } untuk menonaktifkan.
export const ubahBody = Joi.object(kolom).min(1);
