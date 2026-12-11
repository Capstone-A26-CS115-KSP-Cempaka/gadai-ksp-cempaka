// Warna grafik analitik: hijau untuk kondisi baik, merah untuk perlu perhatian, sisanya abu.
// Diambil dari token tema di styles/index.css supaya ikut berubah bila tema diganti.
export const WARNA = {
  baik: 'var(--success)',
  jelek: 'var(--destructive)',
  waspada: 'var(--warning)',
  gelap: 'var(--secondary)', // menonjolkan data tanpa arti baik atau buruk
  abu: 'var(--border)',
  hijauMuda: '#B7E4C7', // batang yang tidak disorot; belum ada tokennya di tema
  hijauPucat: '#E7F6EC', // isi area grafik garis
  abuTua: 'var(--muted-foreground)',
  ink: 'var(--foreground)',
  muted: 'var(--muted-foreground)',
  garis: 'var(--border)',
};

/** Warna angka di samping batang: mengikuti batang yang disorot, selain itu abu. */
export function warnaAngka(warnaBatang) {
  if (warnaBatang === WARNA.abu || warnaBatang === WARNA.hijauMuda) return WARNA.muted;
  if (warnaBatang === WARNA.gelap) return WARNA.ink;
  return warnaBatang;
}

// Tooltip di atas kartu sebelahnya: tanpa z-index, grafik kartu berikutnya menutupinya (DB-41).
export const LAPISAN_TOOLTIP = { zIndex: 20 };
