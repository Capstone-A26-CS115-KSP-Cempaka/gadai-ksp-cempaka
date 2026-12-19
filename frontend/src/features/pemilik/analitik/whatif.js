// Hitungan What-if Simulator. Hasil null bila data aktual kosong atau nol.

/** Angka target yang diketik ("2,5" atau "2.5") dibatasi ke [min, max], 1 desimal; null bila bukan angka. */
export function bacaTarget(teks, min, max) {
  const n = Number(teks.trim().replace(',', '.'));
  if (!teks.trim() || !Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, Math.round(n * 10) / 10));
}

/** Pendapatan bunga bila tarif bunga diganti, pinjaman dan jumlah gadai dianggap tetap. */
export function simulasiBunga({ pendapatan, tarif, target }) {
  if (!pendapatan || !tarif) return null;
  const estimasi = Math.round((pendapatan * target) / tarif);
  return { aktual: pendapatan, estimasi, selisih: estimasi - pendapatan };
}

/** Pinjaman menunggak bila rasio tunggakan diganti, gadai aktif dan rata-rata pinjaman tetap. */
export function simulasiTunggakan({ gadaiAktif, menunggak, pinjamanMenunggak, target }) {
  if (!gadaiAktif || !menunggak) return null;
  const rasio = (menunggak / gadaiAktif) * 100;
  const estimasi = Math.round((pinjamanMenunggak * target) / rasio);
  return {
    rasio,
    aktual: pinjamanMenunggak,
    estimasi,
    selisih: estimasi - pinjamanMenunggak,
    menunggakEstimasi: Math.round((gadaiAktif * target) / 100),
  };
}
