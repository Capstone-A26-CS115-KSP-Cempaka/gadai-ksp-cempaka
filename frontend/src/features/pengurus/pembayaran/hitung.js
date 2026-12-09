// Bantuan tampilan panel Pembayaran & Tebus. Nominal & jatuh tempo dihitung server (GET /tagihan);
// di sini hanya teks dan kecocokan bukti.

/** "1" atau "1–3". */
export const teksBulan = (dari, sampai) => (dari === sampai ? `${dari}` : `${dari}–${sampai}`);

/** Selisih hari kalender a − b untuk tanggal 'YYYY-MM-DD'. */
export const selisihHari = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 86_400_000);

/** Teks & warna kolom Jatuh tempo: "lewat 1 hari" (merah) / "2 hari lagi" (oranye). */
export function teksTempo(t) {
  if (t.sisa_hari_lelang != null) {
    return [
      t.sisa_hari_lelang > 0 ? `batas tebus ${t.sisa_hari_lelang} hari` : 'siap lelang',
      'merah',
    ];
  }
  if (t.sisa_hari < 0) return [`lewat ${-t.sisa_hari} hari`, 'merah'];
  if (t.sisa_hari === 0) return ['hari ini', 'merah'];
  return [`${t.sisa_hari} hari lagi`, 'oranye'];
}

const rapi = (s) =>
  (s ?? '')
    .toUpperCase()
    .replace(/[^A-Z ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
/**
 * Nama pengirim di bukti cocok dengan nama anggota? Bank sering menyingkat ("SITI P.") atau
 * memotong nama, jadi cukup sama atau salah satu awalan yang lain (≥ 3 huruf).
 */
export function namaCocok(pengirim, anggota) {
  const a = rapi(pengirim);
  const b = rapi(anggota);
  if (a.length < 3 || b.length < 3) return false;
  return a === b || a.startsWith(b) || b.startsWith(a);
}
