import Joi from 'joi';
import { persenBody } from '../parameter/parameter.validation.js';

/**
 * Skema Joi Master Data katalog (FR-04, FR-04a, FR-04b).
 * Modul: master-data · Penanggung jawab: Daniel
 */

const id = Joi.number().integer().positive();
const nama = (maks) => Joi.string().trim().min(1).max(maks);
const harga = Joi.number().integer().positive().max(Number.MAX_SAFE_INTEGER);
// Kontrak lama: status_terima dipetakan ke kolom aktif (tidak_diterima = nonaktif). Opsional.
const STATUS_TERIMA = ['diterima', 'perlu_dicek', 'tidak_diterima'];

export const ENTITAS = ['jenis', 'merek', 'model', 'nilai-acuan'];

export const entitasParams = Joi.object({
  entitas: Joi.string()
    .valid(...ENTITAS)
    .required(),
});
export const idParams = entitasParams.keys({ id: id.required() });

// Filter induk untuk daftar; data nonaktif ikut tampil di Master Data.
export const daftarQuery = Joi.object({
  jenis_barang_id: id,
  merek_id: id,
  model_id: id,
});

const alasan = Joi.string().trim().min(5).max(200);

// Jenis barang: persen hanya diisi saat dibuat; perubahannya lewat PUT /parameter/persen-pinjaman/:id
// (modul parameter) supaya tercatat di jejak audit.
const jenis = {
  satuan: Joi.string().valid('unit', 'gram'),
  dokumen_wajib: nama(300),
  pakai_tahun: Joi.boolean(),
  batas_umur_tahun: Joi.number().integer().min(1).max(50).allow(null),
};

export const bodyBuat = {
  jenis: Joi.object({
    nama: nama(50).required(),
    satuan: jenis.satuan.required(),
    persen_pinjaman_maks: persenBody.extract('persen').required(),
    dokumen_wajib: jenis.dokumen_wajib.required(),
    pakai_tahun: jenis.pakai_tahun.required(),
    batas_umur_tahun: jenis.batas_umur_tahun,
  }),
  merek: Joi.object({
    jenis_barang_id: id.required(),
    nama: nama(50).required(),
    nilai_acuan: harga.required(),
  }),
  model: Joi.object({
    merek_id: id.required(),
    nama: nama(60).required(),
  }),
  'nilai-acuan': Joi.object({
    model_id: id.required(),
    tahun: Joi.number()
      .integer()
      .min(1990)
      // BR-21: estimasi hanya menerima sampai tahun berjalan
      .custom((v, helpers) =>
        v <= new Date().getFullYear()
          ? v
          : helpers.error('number.max', { limit: new Date().getFullYear() }),
      )
      .required(),
    nilai_acuan: harga.required(),
    aktif: Joi.boolean(),
    status_terima: Joi.string().valid(...STATUS_TERIMA),
    sumber_harga: nama(150).allow(null),
  }),
};

// Ubah: semua opsional, minimal satu; alasan wajib bila harga berubah (dicek di service).
export const bodyUbah = {
  jenis: Joi.object({ nama: nama(50), ...jenis, aktif: Joi.boolean() }).min(1),
  merek: Joi.object({ nama: nama(50), nilai_acuan: harga, aktif: Joi.boolean(), alasan }).min(1),
  model: Joi.object({ nama: nama(60), aktif: Joi.boolean() }).min(1),
  'nilai-acuan': Joi.object({
    nilai_acuan: harga,
    status_terima: Joi.string().valid(...STATUS_TERIMA),
    sumber_harga: nama(150).allow(null),
    aktif: Joi.boolean(),
    alasan,
  }).min(1),
};

export const riwayatQuery = Joi.object({
  entitas: Joi.string().valid('merek', 'model_tahun').required(),
  entitas_id: id.required(),
});
