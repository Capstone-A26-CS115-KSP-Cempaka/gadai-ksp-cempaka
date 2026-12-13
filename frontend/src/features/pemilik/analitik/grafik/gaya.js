// Warna grafik analitik, sama dengan palet notebook explanatory-analysis.ipynb:
// hijau gelap untuk data yang disorot, hijau Cempaka untuk data utama/ditebus, lime untuk aksen,
// netral untuk batang yang tidak disorot, merah untuk lewat tempo/lelang, amber untuk waspada.
// Yang punya token tema diambil dari styles/index.css supaya ikut berubah bila tema diganti.
// Hijau & merah grafik sengaja lebih gelap dari token status (#059638 / #DC2626) supaya selaras
// dengan hijau gelap & lime, dan lebih mudah dibedakan pembaca buta warna (ΔE deutan 6,7 vs 3,2).
export const WARNA = {
  baik: '#067647', // success-700, juga dipakai di aplikasi (mis. "Baru saja")
  jelek: '#B42318', // error-700, juga dipakai di aplikasi (mis. nilai lama Jejak audit)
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
