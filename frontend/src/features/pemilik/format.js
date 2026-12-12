const angka = new Intl.NumberFormat('id-ID', { maximumFractionDigits: 1 });

/**
 * Rupiah ringkas untuk kartu & grafik Pemilik: 742500000 -> "Rp 742,5 jt".
 * @param {number} n
 * @param {boolean} [denganRp]
 */
export function rupiahRingkas(n, denganRp = true) {
  const [bagi, satuan] =
    n >= 1e9 ? [1e9, ' M'] : n >= 1e6 ? [1e6, ' jt'] : n >= 1e3 ? [1e3, ' rb'] : [1, ''];
  return `${denganRp ? 'Rp ' : ''}${angka.format(n / bagi)}${satuan}`;
}

const tanggal = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
});

/** "2026-12-03T00:00:00Z" -> "3 Des 2026" (WIB). */
export const tanggalSingkat = (iso) => (iso ? tanggal.format(new Date(iso)) : '—');

const namaBulan = new Intl.DateTimeFormat('id-ID', {
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
});
const bulanWib = (iso) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(iso)).slice(0, 7);

/** "2026-11" → "November 2026". */
export const labelBulan = (ym) => namaBulan.format(new Date(`${ym}-15T00:00:00Z`));

/** Bulan (YYYY-MM, WIB) yang punya pengajuan, terbaru dulu; bulan ini selalu ada. */
export function daftarBulan(daftar) {
  const kini = bulanWib(new Date().toISOString());
  return [...new Set([kini, ...(daftar ?? []).map((p) => bulanWib(p.diajukan_pada))])].sort(
    (a, b) => b.localeCompare(a),
  );
}

/** Pengajuan yang masuk pada bulan `ym` (WIB). */
export const pengajuanBulan = (daftar, ym) =>
  (daftar ?? []).filter((p) => bulanWib(p.diajukan_pada) === ym);
