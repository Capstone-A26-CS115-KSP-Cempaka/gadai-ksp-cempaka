import Joi from 'joi';
import { tanggalWib } from '../pengajuan/pengajuan.peninjauan.js';

/**
 * Skema Joi modul transaksi. Penanggung jawab: Daniel.
 */

export const JUMLAH_BULAN_MAKS = 12;

export const kodeParams = Joi.object({
  kode: Joi.string()
    .pattern(/^GD-\d{4}-\d{4}$/)
    .required()
    .messages({ '*': 'Kode transaksi tidak valid.' }),
});

const hariIni = () => tanggalWib(new Date()).toISOString().slice(0, 10);

/** POST /transaksi/:kode/pembayaran (FR-13). */
export const pembayaranBody = Joi.object({
  jumlah_bulan: Joi.number()
    .integer()
    .min(1)
    .max(JUMLAH_BULAN_MAKS)
    .required()
    .messages({ '*': `Jumlah bulan dibayar 1–${JUMLAH_BULAN_MAKS}.` }),
  tanggal_bayar: Joi.string()
    .pattern(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/)
    .custom((v, h) => (v > hariIni() ? h.error('any.invalid') : v))
    .messages({
      'string.pattern.base': 'Tanggal bayar harus berformat YYYY-MM-DD.',
      'any.invalid': 'Tanggal bayar tidak boleh melewati hari ini.',
    }),
  metode: Joi.string()
    .valid('tunai', 'transfer')
    .default('tunai')
    .messages({ '*': 'Metode tunai atau transfer.' }),
  // shortcut: kolom catatan belum ada di PembayaranBunga; diterima tapi belum disimpan sampai skema ditambah.
  catatan: Joi.string()
    .trim()
    .allow('')
    .max(200)
    .messages({ '*': 'Catatan maksimal 200 karakter.' }),
});
