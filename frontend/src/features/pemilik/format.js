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
