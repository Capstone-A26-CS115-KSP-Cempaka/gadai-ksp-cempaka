import { describe, it, expect } from 'vitest';
import Joi from 'joi';
import { validate } from '../src/middlewares/validate.js';

const skema = Joi.object({
  tahun: Joi.number().integer().min(1990).required(),
  nilai_acuan: Joi.number().positive().required(),
  catatan: Joi.string().required().messages({ '*': 'Catatan wajib diisi.' }),
});

const jalankan = (body) => {
  let galat;
  validate({ body: skema })({ body }, {}, (e) => (galat = e));
  return galat;
};

describe('validate: pesan bahasa Indonesia', () => {
  it('menerjemahkan pesan bawaan Joi dan merapikan nama kolom', () => {
    const galat = jalankan({ tahun: 1989, nilai_acuan: 0 });
    expect(galat.details).toEqual([
      { field: 'tahun', message: 'Tahun minimal 1990.' },
      { field: 'nilai_acuan', message: 'Nilai acuan harus lebih dari 0.' },
      { field: 'catatan', message: 'Catatan wajib diisi.' },
    ]);
  });

  it('tahun berupa teks ditolak dengan pesan bahasa Indonesia', () => {
    const galat = jalankan({ tahun: 'abc', nilai_acuan: 1, catatan: 'x' });
    expect(galat.details).toEqual([{ field: 'tahun', message: 'Tahun harus berupa angka.' }]);
  });

  it('lolos tanpa galat bila data valid', () => {
    expect(jalankan({ tahun: 2020, nilai_acuan: 1, catatan: 'x' })).toBeUndefined();
  });
});
