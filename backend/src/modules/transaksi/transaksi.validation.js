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

/** Tanggal YYYY-MM-DD, paling lambat hari ini (WIB). Kosong = sekarang. */
const tanggalLalu = (label) =>
  Joi.string()
    .pattern(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/)
    .custom((v, h) => (v > hariIni() ? h.error('any.invalid') : v))
    .messages({
      'string.pattern.base': `${label} harus berformat YYYY-MM-DD.`,
      'any.invalid': `${label} tidak boleh melewati hari ini.`,
    });

const rupiah = (pesan) =>
  Joi.number().integer().positive().max(Number.MAX_SAFE_INTEGER).messages({ '*': pesan });
// Nominal yang dilihat pengurus; server menghitung ulang dan menolak bila berbeda.
const nominal = rupiah('Nominal tagihan wajib dikirim (bilangan bulat rupiah).').required();
// Tunai: uang yang diterima dari anggota; kembalian dihitung server. Kurang dari tagihan → 400.
const uangDiterima = rupiah('Uang diterima harus bilangan bulat rupiah.');

/** POST /transaksi/:kode/pembayaran (FR-13). */
export const pembayaranBody = Joi.object({
  jumlah_bulan: Joi.number()
    .integer()
    .min(1)
    .max(JUMLAH_BULAN_MAKS)
    .required()
    .messages({ '*': `Jumlah bulan dibayar 1–${JUMLAH_BULAN_MAKS}.` }),
  tanggal_bayar: tanggalLalu('Tanggal bayar'),
  nominal,
  uang_diterima: uangDiterima,
  // shortcut: kolom catatan belum ada di PembayaranBunga; diterima tapi belum disimpan sampai skema ditambah.
  catatan: Joi.string()
    .trim()
    .allow('')
    .max(200)
    .messages({ '*': 'Catatan maksimal 200 karakter.' }),
});

/** GET /transaksi/:kode/tagihan (rincian tebus sebelum konfirmasi, BR-05). */
export const tagihanQuery = Joi.object({
  tanggal: tanggalLalu('Tanggal'),
  // Pratinjau bayar bunga di panel pengurus: berapa bulan yang akan dibayar.
  jumlah_bulan: Joi.number()
    .integer()
    .min(1)
    .max(JUMLAH_BULAN_MAKS)
    .default(1)
    .messages({ '*': `Jumlah bulan 1–${JUMLAH_BULAN_MAKS}.` }),
});

/** POST /transaksi/:kode/tebus (FR-15). */
const centang = Joi.boolean().valid(true).required();
export const tebusBody = Joi.object({
  tanggal_tebus: tanggalLalu('Tanggal tebus'),
  nominal,
  uang_diterima: uangDiterima,
  // Checklist serah terima (P7): ketiganya wajib dicentang sebelum barang diserahkan.
  serah_terima: Joi.object({ identitas: centang, barang: centang, kondisi: centang })
    .required()
    .messages({ '*': 'Lengkapi checklist serah terima: identitas, barang dari gudang, kondisi.' }),
});

/** POST /transaksi/:kode/lelang (FR-21): tandai terjual. */
export const lelangBody = Joi.object({
  tanggal_lelang: tanggalLalu('Tanggal terjual').required(),
  hasil_lelang: Joi.number()
    .integer()
    .positive()
    .max(Number.MAX_SAFE_INTEGER)
    .required()
    .messages({ '*': 'Hasil penjualan wajib diisi, bilangan bulat rupiah lebih dari 0.' }),
});

/** PATCH /transaksi/:kode/pembayaran/:id/batal (FR-16). */
export const pembayaranParams = kodeParams.keys({
  id: Joi.number().integer().positive().required(),
});
export const batalBody = Joi.object({
  alasan: Joi.string()
    .trim()
    .min(5)
    .max(200)
    .required()
    .messages({ '*': 'Alasan pembatalan wajib diisi (5–200 karakter).' }),
});
