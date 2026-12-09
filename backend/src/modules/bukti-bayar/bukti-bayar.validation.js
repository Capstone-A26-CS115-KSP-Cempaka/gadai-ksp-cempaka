import Joi from 'joi';
import { tanggalWib } from '../pengajuan/pengajuan.peninjauan.js';
import { kodeParams, pembayaranBody } from '../transaksi/transaksi.validation.js';

/**
 * Skema Joi bukti transfer (FR-47, FR-49, BR-22, BR-24).
 * Modul: bukti-bayar · Penanggung jawab: Hafizh
 */

const id = (pesan) =>
  Joi.number().integer().positive().messages({ '*': pesan, 'any.required': pesan });

/** Tanggal 'YYYY-MM-DD' yang benar-benar ada dan tidak melewati hari ini (WIB). */
const tanggal = Joi.string()
  .pattern(/^\d{4}-\d{2}-\d{2}$/)
  .custom((v, h) => {
    const d = new Date(`${v}T00:00:00Z`);
    const ada = !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v);
    return ada && d <= tanggalWib(new Date()) ? v : h.error('any.invalid');
  })
  .messages({
    '*': 'Tanggal transfer harus berformat YYYY-MM-DD dan tidak melewati hari ini.',
    'any.required': 'Isi tanggal transfer.',
  });

const jenis = Joi.string()
  .valid('bunga', 'tebus')
  .required()
  .messages({ '*': 'Pilih bayar bunga atau tebus.' });
// Batas bulan sama dengan pembayaran di loket; tebus tidak memakai jumlah bulan (BR-22).
const jumlahBulan = Joi.when('jenis', {
  is: 'bunga',
  then: pembayaranBody.extract('jumlah_bulan'),
  otherwise: Joi.any().strip(),
});

/** GET /transaksi/:kode/tagihan; tanggal kosong = hari ini. */
export const tagihanQuery = Joi.object({ jenis, jumlah_bulan: jumlahBulan, tanggal });

/** POST /transaksi/:kode/bukti-bayar (multipart: semua nilai datang sebagai teks). */
export const buktiBody = Joi.object({
  jenis,
  jumlah_bulan: jumlahBulan,
  rekening_tujuan_id: id('Pilih rekening tujuan.').required(),
  nominal_transfer: Joi.number()
    .integer()
    .positive()
    .required()
    .messages({ '*': 'Isi nominal yang diterima koperasi.' }),
  tanggal_transfer: tanggal.required(),
  catatan: Joi.string()
    .trim()
    .allow('')
    .max(200)
    .messages({ '*': 'Catatan maksimal 200 karakter.' }),
  // Opsional, membantu pengurus mencocokkan dengan mutasi rekening.
  nama_pengirim: Joi.string()
    .trim()
    .allow('')
    .max(100)
    .messages({ '*': 'Nama pengirim maksimal 100 karakter.' }),
  no_referensi: Joi.string()
    .trim()
    .allow('')
    .max(40)
    .messages({ '*': 'No. referensi maksimal 40 karakter.' }),
});

/** GET /bukti-bayar?transaksi=GD-… */
export const daftarQuery = Joi.object({ transaksi: kodeParams.extract('kode').optional() });

export const idParams = Joi.object({ id: id('Bukti tidak valid.').required() });
