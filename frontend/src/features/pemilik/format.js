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
