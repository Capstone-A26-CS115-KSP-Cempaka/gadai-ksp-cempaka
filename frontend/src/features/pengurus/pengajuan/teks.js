const ringkas = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 2 });

/** "Rp 6,48 jt" seperti rentang pinjaman di Figma. */
export const jt = (n) => `Rp ${ringkas.format(n)}`;

/** "iPhone 12 · 2021 · 1 unit" */
export const teksBarang = (p) =>
  [p.nama_barang, p.tahun_barang, `${p.jumlah} ${p.satuan ?? 'unit'}`].filter(Boolean).join(' · ');

export const inisial = (nama = '') =>
  nama
    .split(/\s+/)
    .map((k) => k[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
