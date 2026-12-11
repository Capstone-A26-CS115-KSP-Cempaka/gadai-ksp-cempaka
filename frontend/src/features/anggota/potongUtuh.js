// Pemecah teks untuk TeksUtuh. Penanggung jawab: Hafizh.

// Kode dokumen, tanggal, "ke-N", dan nominal; satu grup tangkap supaya split menyisakan bagiannya.
const UTUH =
  /((?:GD|KW|BP|PG|DF|AG)-[\d-]*\d|\d{1,2} [A-Z][a-z]{2,8} \d{4}|ke-\d+(?:–\d+)?|Rp\s?[\d.]+)/;

/**
 * Pecah teks: indeks ganjil = bagian yang harus tetap satu baris. Pemisah " · " (pesan lama
 * di basis data) diganti koma.
 * @param {string} teks
 * @returns {string[]}
 */
export const potongUtuh = (teks) => String(teks).replaceAll(' · ', ', ').split(UTUH);
