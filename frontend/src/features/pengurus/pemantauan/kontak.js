// Pop up "Hubungi anggota" di Pemantauan: format nomor HP dan keterangan tunggakan.
// Modul murni (tanpa React / alias @) agar bisa dites dengan `npm test`.

/** "081234567890" → "0812-3456-7890" (kelompok 4 angka); selain angka dibuang. Kosong → "-". */
export function formatNomorHp(nomor) {
  const angka = String(nomor ?? '').replace(/\D/g, '');
  if (!angka) return '-';
  return angka.match(/.{1,4}/g).join('-');
}

/** Hanya angka, untuk disalin ke papan klip ("0812-3456-7890" → "081234567890"). */
export const nomorPolos = (nomor) => String(nomor ?? '').replace(/\D/g, '');

/** Sisa hari ke jatuh tempo → "7 hari lagi" / "jatuh tempo hari ini" / "terlambat 26 hari". */
export const sisaHari = (n) =>
  n > 0 ? `${n} hari lagi` : n === 0 ? 'jatuh tempo hari ini' : `terlambat ${-n} hari`;

/**
 * Keterangan di bawah lencana penanda: tunggakan bila ada, selain itu jatuh tempo.
 * @param {{ bulan_tertunggak: number, sisa_hari: number }} t gadai dari GET /pemantauan
 * @param {string} tanggal jatuh tempo pendek, mis. "18 Des"
 * @returns {{ teks: string, telat: boolean }} telat = ditulis merah
 */
export function keteranganPenanda(t, tanggal) {
  const telat = t.bulan_tertunggak > 0 || t.sisa_hari < 0;
  const teks =
    t.bulan_tertunggak > 0
      ? `${t.bulan_tertunggak} bulan bunga · ${sisaHari(t.sisa_hari)}`
      : `Jatuh tempo ${tanggal} · ${sisaHari(t.sisa_hari)}`;
  return { teks, telat };
}
