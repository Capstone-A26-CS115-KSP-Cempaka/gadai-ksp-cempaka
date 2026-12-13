/**
 * Label & warna Gadai Saya untuk A10 & A11 (FR-39).
 * Modul: anggota · Penanggung jawab: Hafizh
 * Hanya hitungan jatuh tempo; penanda menunggak/siap lelang (FR-18) milik Daniel.
 */

export const WARNA_BULAN = {
  dibayar: { label: 'Dibayar', ruas: 'bg-success', teks: 'text-success' },
  terlewat: { label: 'Terlewat', ruas: 'bg-destructive', teks: 'text-destructive' },
  berikutnya: { label: 'Berikutnya', ruas: 'bg-primary', teks: 'text-warning' },
  akan_datang: { label: 'Akan datang', ruas: 'bg-border', teks: 'text-muted-foreground' },
};

/**
 * Lencana satu gadai, mis. "Jatuh tempo 5 hari lagi".
 * @param {object} g item dari GET /transaksi
 * @param {number} ambang parameter ambang_jatuh_tempo_hari
 * @returns {{ label: string, kelas: string }}
 */
export function lencanaGadai(g, ambang) {
  if (g.status === 'ditebus') return { label: 'Ditebus', kelas: 'bg-blue-50 text-blue-600' };
  if (g.status === 'dilelang') return { label: 'Dilelang', kelas: 'bg-warning/10 text-warning' };
  if (g.status === 'terjual') return { label: 'Terjual', kelas: 'bg-muted text-muted-foreground' };
  if (g.jatuh_tempo_terlewat > 0)
    return {
      label: `Lewat ${g.jatuh_tempo_terlewat} jatuh tempo`,
      kelas: 'bg-destructive/10 text-destructive',
    };
  if (g.hari_ke_jatuh_tempo <= ambang)
    return {
      label: g.hari_ke_jatuh_tempo
        ? `Jatuh tempo ${g.hari_ke_jatuh_tempo} hari lagi`
        : 'Jatuh tempo hari ini',
      kelas: 'bg-warning/10 text-warning',
    };
  return { label: 'Lancar', kelas: 'bg-success/10 text-success' };
}

/**
 * Empat ruas "Bulan bunga" kartu A10: bulan berikutnya dan sampai 3 bulan sebelumnya.
 * @param {object} g item dari GET /transaksi
 * @returns {{ bulan: number, status: keyof WARNA_BULAN }[]}
 */
export function ruasBulan(g) {
  const berikutnya = g.bulan_terbayar + g.jatuh_tempo_terlewat + 1;
  const awal = Math.max(1, berikutnya - 3);
  return [0, 1, 2, 3].map((i) => {
    const bulan = awal + i;
    if (bulan <= g.bulan_terbayar) return { bulan, status: 'dibayar' };
    if (bulan < berikutnya) return { bulan, status: 'terlewat' };
    return { bulan, status: bulan === berikutnya ? 'berikutnya' : 'akan_datang' };
  });
}

/** Rentang bulan bunga, mis. "3" atau "3–5". */
export const teksBulan = (b) =>
  b.bulan_dari === b.bulan_sampai ? `${b.bulan_dari}` : `${b.bulan_dari}–${b.bulan_sampai}`;

/** Kalimat rincian biaya tebus, mis. "Pokok + bunga 2 bulan · tanpa denda" (BR-05). */
export const rincianTebus = (g) =>
  `Pokok${g.bulan_belum_dibayar ? ` + bunga ${g.bulan_belum_dibayar} bulan` : ''}, tanpa denda`;
