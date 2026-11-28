import { angka } from '../format.js';

/**
 * Isi tooltip grafik analitik: satu baris per seri, angka persis dari data (bukan angka label
 * yang dibulatkan). Murni, tanpa React (diuji dengan node --test).
 * @param {object} baris satu baris data grafik
 * @param {Array<{ kunci: string, judul: string, format: (nilai: number) => string }>} seri
 * @returns {Array<{ judul: string, teks: string }>}
 */
export function isiTooltip(baris, seri) {
  return seri.map(({ kunci, judul, format }) => ({
    judul,
    teks: baris[kunci] == null ? '-' : format(baris[kunci]),
  }));
}

/**
 * Keterangan tooltip kartu Tunggakan. Dalam rentang/tahun, API menjumlahkan gadai aktif dan
 * menunggak dari semua akhir bulan (satu gadai terhitung sekali per akhir bulan), jadi
 * ditampilkan sebagai rata-rata per akhir bulan, bukan jumlah.
 * @param {{ menunggak: number, gadai_aktif: number }} baris
 * @param {number} jumlahAkhirBulan banyak akhir bulan dalam periode (per_bulan.length)
 */
export function detailTunggakan({ menunggak, gadai_aktif }, jumlahAkhirBulan) {
  if (jumlahAkhirBulan <= 1) return `${angka(menunggak)} dari ${angka(gadai_aktif)} gadai aktif`;
  const rata = (n) => angka(n / jumlahAkhirBulan, 1);
  return `Rata-rata ${rata(menunggak)} dari ${rata(gadai_aktif)} gadai aktif per akhir bulan (${jumlahAkhirBulan} akhir bulan)`;
}
