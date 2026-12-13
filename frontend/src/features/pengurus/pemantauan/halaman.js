// Pagination daftar prioritas di halaman Pemantauan (20 per halaman) dan daftar anggota per
// segmen di Analitik (10 per halaman). Modul murni agar bisa dites dengan `npm test`.

export const PER_HALAMAN = 20;

/** Jumlah halaman (minimal 1) untuk `jumlah` baris. */
export const jumlahHalaman = (jumlah, per = PER_HALAMAN) => Math.max(1, Math.ceil(jumlah / per));

/** Nomor halaman dari URL (?hal=), dibatasi 1..total; nilai rusak → 1. */
export function halamanDariUrl(teks, total) {
  const n = Number.parseInt(teks, 10);
  return Number.isFinite(n) ? Math.min(Math.max(n, 1), total) : 1;
}

/**
 * Tombol nomor halaman, paling banyak 7 tempat; '…' = nomor yang dilewati.
 * Mis. halaman 6 dari 25 → [1, '…', 5, 6, 7, '…', 25].
 * @returns {(number|'…')[]}
 */
export function nomorHalaman(halaman, total) {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  if (halaman <= 4) return [1, 2, 3, 4, 5, '…', total];
  if (halaman >= total - 3) return [1, '…', total - 4, total - 3, total - 2, total - 1, total];
  return [1, '…', halaman - 1, halaman, halaman + 1, '…', total];
}

/** "Menampilkan 21–40 dari 493 gadai"; satuan bisa diganti, mis. "anggota". */
export function teksRentang(halaman, jumlah, satuan = 'gadai', per = PER_HALAMAN) {
  if (!jumlah) return `Tidak ada ${satuan}`;
  const awal = (halaman - 1) * per + 1;
  const akhir = Math.min(halaman * per, jumlah);
  return `Menampilkan ${awal}–${akhir} dari ${jumlah} ${satuan}`;
}
