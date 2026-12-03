// Hitungan tampilan panel Pembayaran & Tebus. Angka yang disimpan tetap dihitung ulang server;
// di sini hanya untuk pratinjau (jatuh tempo baru, kembalian, kecocokan bukti).

/** Tambah n bulan ke tanggal 'YYYY-MM-DD'; tanggal 31 → hari terakhir bulan tujuan (BR-03). */
export function tambahBulan(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const akhir = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, akhir))).toISOString().slice(0, 10);
}

/** Jatuh tempo setelah bulan 1..terbayar lunas (sama dengan jatuhTempo di backend). */
export const jatuhTempoSetelah = (tanggalGadai, terbayar) =>
  tambahBulan(tanggalGadai, terbayar + 1);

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
