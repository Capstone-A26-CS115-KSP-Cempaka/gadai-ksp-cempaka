import Joi from 'joi';
import { SEGMEN_KODE, keWib } from './analitik.hitung.js';
import { BAGIAN_RINCIAN } from './analitik.rincian.js';

/**
 * Skema Joi query periode analitik.
 * Modul: analitik · Penanggung jawab: Patrich
 *   bulan_akhir  : YYYY-MM (tahun 20xx), paling lambat bulan berjalan (WIB); bawaan bulan lalu
 *   jumlah_bulan : bilangan bulat 1..24; bawaan 6 (pendapatan-bunga: 12).
 *                  Bagian snapshot (jenis-barang, rfm, binning, wilayah) memakai snapshotQuery:
 *                  jumlah_bulan diabaikan (dibuang oleh validate, tidak dianggap galat).
 */
export const JUMLAH_BULAN_MAKS = 24;

const bulanBerjalan = () => keWib(new Date()).toISOString().slice(0, 7);

const bulanAkhir = Joi.string()
  .pattern(/^20\d{2}-(0[1-9]|1[0-2])$/)
  .custom((v, helpers) => (v > bulanBerjalan() ? helpers.error('any.invalid') : v))
  .messages({
    'string.pattern.base': 'bulan_akhir harus berformat YYYY-MM.',
    'any.invalid': 'bulan_akhir tidak boleh melewati bulan berjalan.',
  });

export const snapshotQuery = Joi.object({ bulan_akhir: bulanAkhir });

/** Query /rfm/anggota: segmen wajib (kode pendek), bulan_akhir seperti bagian snapshot. */
export const rfmAnggotaQuery = Joi.object({
  bulan_akhir: bulanAkhir,
  segmen: Joi.string()
    .valid(...Object.keys(SEGMEN_KODE))
    .required()
    .messages({
      'any.required': 'segmen wajib diisi.',
      'any.only': `segmen harus salah satu dari: ${Object.keys(SEGMEN_KODE).join(', ')}.`,
    }),
});

export const periodeQuery = Joi.object({
  bulan_akhir: bulanAkhir,
  jumlah_bulan: Joi.number()
    .integer()
    .min(1)
    .max(JUMLAH_BULAN_MAKS)
    .messages({
      'number.base': 'jumlah_bulan harus berupa angka.',
      'number.integer': 'jumlah_bulan harus bilangan bulat.',
      'number.min': 'jumlah_bulan minimal 1.',
      'number.max': `jumlah_bulan maksimal ${JUMLAH_BULAN_MAKS}.`,
    }),
});

/** Rincian pop-up: bagian grafik di path; batang yang diklik (filter) dan halaman di query. */
export const PER_HALAMAN_MAKS = 20;

export const rincianParams = Joi.object({
  bagian: Joi.string()
    .valid(...Object.keys(BAGIAN_RINCIAN))
    .required(),
});

export const rincianQuery = periodeQuery.keys({
  tampilan: Joi.string().valid('jenis', 'bulan', 'pinjaman'),
  filter: Joi.string().trim().max(60).allow(''),
  halaman: Joi.number().integer().min(1).default(1),
  per_halaman: Joi.number().integer().min(1).max(PER_HALAMAN_MAKS).default(PER_HALAMAN_MAKS),
});
