// Warna grafik analitik, sama dengan palet notebook explanatory-analysis.ipynb:
// hijau gelap untuk data yang disorot, hijau Cempaka untuk data utama/ditebus, lime untuk aksen,
// netral untuk batang yang tidak disorot, merah untuk lewat tempo/lelang, amber untuk waspada.
// Yang punya token tema diambil dari styles/index.css supaya ikut berubah bila tema diganti.
export const WARNA = {
  baik: 'var(--success)', // #059638
  jelek: 'var(--destructive)', // #DC2626
  waspada: 'var(--warning)', // #D97706
  gelap: 'var(--secondary)', // #0E2A1A
  lime: '#B6F24A', // brand/lime-muted di notebook; belum ada tokennya di tema
  netral: '#D0D5DD', // batang yang tidak disorot di notebook; belum ada tokennya di tema
  abu: 'var(--border)',
  abuTua: 'var(--muted-foreground)',
  ink: 'var(--foreground)',
  muted: 'var(--muted-foreground)',
  garis: 'var(--border)',
};

// Tooltip di atas kartu sebelahnya: tanpa z-index, grafik kartu berikutnya menutupinya (DB-41).
export const LAPISAN_TOOLTIP = { zIndex: 20 };
