import Joi from 'joi';

/**
 * Daftar parameter gadai beserta rentang wajarnya, dan skema Joi-nya (FR-05).
 * Modul: parameter · Penanggung jawab: Hafizh
 */

/**
 * Rentang per kunci; `desimal` = angka di belakang koma yang diterima.
 * batas_lelang_bulan minimal 2: penanda "Mendekati lelang" = batas − 1 dan harus sudah tertunggak.
 * @type {Record<string, { min: number, maks: number, desimal: number }>}
 */
export const PARAMETER = {
  bunga_persen: { min: 0.1, maks: 10, desimal: 2 },
  masa_gadai_bulan: { min: 1, maks: 24, desimal: 0 },
  ambang_jatuh_tempo_hari: { min: 1, maks: 30, desimal: 0 },
  batas_lelang_bulan: { min: 2, maks: 12, desimal: 0 },
  batas_kedatangan_hari: { min: 1, maks: 30, desimal: 0 },
  faktor_pinjaman_min: { min: 0.1, maks: 1, desimal: 2 },
  maks_pengajuan_aktif: { min: 1, maks: 10, desimal: 0 },
  faktor_grade_a: { min: 0.1, maks: 1, desimal: 2 },
  faktor_grade_b: { min: 0.1, maks: 1, desimal: 2 },
  faktor_grade_c: { min: 0.1, maks: 1, desimal: 2 },
  hari_tinjau_harga: { min: 1, maks: 365, desimal: 0 },
};

/** Persentase pinjaman maksimal per jenis barang. */
export const RENTANG_PERSEN = { min: 70, maks: 85, desimal: 2 };

const teks = (n) => n.toLocaleString('id-ID');

/** Angka dalam rentang; kelebihan desimal ditolak, bukan dibulatkan diam-diam. */
const angka = ({ min, maks, desimal }) =>
  Joi.number()
    .min(min)
    .max(maks)
    .custom((v, bantu) => (Number(v.toFixed(desimal)) === v ? v : bantu.error('any.invalid')))
    .required()
    .messages({
      '*': `Isi angka ${teks(min)} sampai ${teks(maks)}${
        desimal ? `, paling banyak ${desimal} angka di belakang koma` : ' tanpa koma'
      }.`,
    });

export const kunciParams = Joi.object({
  kunci: Joi.string()
    .valid(...Object.keys(PARAMETER))
    .required()
    .messages({ '*': 'Parameter tidak dikenal.' }),
});

export const idParams = Joi.object({
  id: Joi.number().integer().positive().required().messages({ '*': 'Jenis barang tidak valid.' }),
});

/** Skema body per kunci parameter. */
export const nilaiBody = Object.fromEntries(
  Object.entries(PARAMETER).map(([kunci, r]) => [kunci, Joi.object({ nilai: angka(r) })]),
);

export const persenBody = Joi.object({ persen: angka(RENTANG_PERSEN) });
