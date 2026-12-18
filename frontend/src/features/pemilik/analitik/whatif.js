// Hitungan What-if Simulator. Hasil null bila data aktual kosong atau nol.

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
