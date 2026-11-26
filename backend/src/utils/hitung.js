/**
 * Rumus perhitungan gadai (BR-01, BR-02, BR-03, BR-05, BR-31). Semua uang rupiah bulat.
 * Bunga dan faktor selalu dikirim pemanggil dari parameter (FR-05) atau snapshot, tanpa nilai bawaan.
 * Persen/faktor diubah ke bilangan bulat per 10.000 agar tidak ada galat pecahan
 * (mis. 4.400.000 × 0,9 = 3.960.000,0000000005).
 */

const SKALA = 10_000;
const keSkala = (pecahan) => Math.round(Number(pecahan) * SKALA);
const kali = (nilai, pecahan) => (nilai * keSkala(pecahan)) / SKALA;

/** BR-01: taksiran = nilai acuan × jumlah (jumlah boleh 1 desimal, bulat ke bawah). */
export const taksiran = (nilaiAcuan, jumlah) =>
  Math.floor((Number(nilaiAcuan) * Math.round(jumlah * 10)) / 10);

/** BR-01: maks = taksiran × persen jenis (bulat ke bawah). persen dalam persen (80 = 80%). */
export const pinjamanMaks = (nilaiTaksiran, persen) =>
  Math.floor(kali(nilaiTaksiran, persen / 100));

/** BR-01: min = faktor × maks (bulat ke atas). */
export const pinjamanMin = (maks, faktorMin) => Math.ceil(kali(maks, faktorMin));

/** BR-02: bunga per bulan = pinjaman × bunga persen. */
export const bungaBulanan = (pinjaman, bungaPersen) =>
  Math.round(kali(pinjaman, bungaPersen / 100));

/** BR-31: saran = acuan × jumlah × faktor grade × persen jenis (bulat ke bawah). */
export const pinjamanDisarankan = (nilaiAcuan, jumlah, faktorGrade, persen) =>
  Math.floor(kali(kali(taksiran(nilaiAcuan, jumlah), faktorGrade), persen / 100));

/** Tambah bulan pada tanggal (UTC); tanggal yang tidak ada → hari terakhir bulan itu. */
export function tambahBulan(tanggal, bulan) {
  const d = new Date(tanggal);
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + bulan, 1));
  const akhir = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(d.getUTCDate(), akhir));
  return target;
}

/** BR-03: jatuh tempo = tanggal gadai + (bulan terbayar + 1) bulan. */
export const jatuhTempo = (tanggalGadai, bulanTerbayar = 0) =>
  tambahBulan(tanggalGadai, bulanTerbayar + 1);

/** Jumlah periode bulan yang sudah berjalan per `hari` (hari gadai = bulan ke-1). */
export function bulanBerjalan(tanggalGadai, hari) {
  let n = 1;
  // shortcut: hari jatuh tempo masih dihitung bulan itu; konfirmasi ke koperasi bila beda.
  while (tambahBulan(tanggalGadai, n) < new Date(hari)) n++;
  return n;
}

/** Bulan yang jatuh temponya sudah lewat tetapi belum dibayar (dasar penanda tunggakan, FR-18). */
export const bulanTertunggak = (tanggalGadai, bulanTerbayar, hari) =>
  Math.max(0, bulanBerjalan(tanggalGadai, hari) - 1 - bulanTerbayar);

/**
 * BR-05: pokok + bunga penuh semua bulan belum dibayar sampai bulan berjalan
 * (tanpa pro-rata, denda, atau admin). Bayar di muka → tidak ada bunga tersisa.
 */
export function biayaTebus({ pinjaman, bungaPersen, tanggalGadai, hari, bulanTerbayar = 0 }) {
  const tertunggak = Math.max(0, bulanBerjalan(tanggalGadai, hari) - bulanTerbayar);
  return {
    bulan_tertunggak: tertunggak,
    biaya: pinjaman + tertunggak * bungaBulanan(pinjaman, bungaPersen),
  };
}
