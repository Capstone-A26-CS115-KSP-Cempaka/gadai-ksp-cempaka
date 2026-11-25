import Joi from 'joi';
import { estimasiQuery } from '../katalog/katalog.validation.js';

/**
 * Skema Joi modul pengajuan (FR-34, FR-35, BR-15).
 * Modul: pengajuan · Penanggung jawab: Hafizh
 */

const id = (pesan) =>
  Joi.number().integer().positive().messages({ '*': pesan, 'any.required': pesan });

// Body multipart: semua nilai datang sebagai teks, Joi mengubahnya ke angka/boolean.
export const pengajuanBody = Joi.object({
  jenis_barang_id: id('Pilih jenis barang.').required(),
  merek_id: id('Pilih merek barang.').required(),
  model_id: id('Model barang tidak valid.'),
  // Aturan tahun & jumlah sama persis dengan estimasi (BR-15, BR-21).
  tahun_barang: estimasiQuery.extract('tahun'),
  jumlah: estimasiQuery.extract('jumlah'),
  deskripsi: Joi.string()
    .trim()
    .min(10)
    .max(500)
    .required()
    .messages({ '*': 'Deskripsi 10–500 karakter.' }),
  pinjaman_diminta: Joi.number()
    .integer()
    .positive()
    .required()
    .messages({ '*': 'Isi nominal pinjaman.' }),
  // BR-12: estimasi bukan janji, anggota wajib menyetujui.
  setuju: Joi.boolean()
    .valid(true)
    .required()
    .messages({ '*': 'Centang persetujuan terlebih dahulu.' }),
});

export const kodeParams = Joi.object({
  kode: Joi.string()
    .pattern(/^PG-\d{4}-\d{4}$/)
    .required()
    .messages({ '*': 'Kode pengajuan tidak valid.' }),
});

export const berkasParams = kodeParams.keys({ id: id('Berkas tidak valid.').required() });
