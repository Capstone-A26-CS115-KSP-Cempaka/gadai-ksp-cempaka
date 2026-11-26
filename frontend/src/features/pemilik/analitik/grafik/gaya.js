// Warna grafik analitik: hijau untuk kondisi baik, merah untuk perlu perhatian, sisanya abu.
// Diambil dari token tema di styles/index.css supaya ikut berubah bila tema diganti.
export const WARNA = {
  baik: 'var(--success)',
  jelek: 'var(--destructive)',
  waspada: 'var(--warning)',
  gelap: 'var(--secondary)', // menonjolkan data tanpa arti baik atau buruk
  abu: '#D0D5DD', // belum ada tokennya di tema
  pucat: 'var(--border)',
  abuTua: 'var(--muted-foreground)',
  muda: '#EEF0F2', // belum ada tokennya di tema
  ink: 'var(--foreground)',
  muted: 'var(--muted-foreground)',
  garis: 'var(--border)',
};

export const sumbu = {
  axisLine: false,
  tickLine: false,
  tick: { fill: WARNA.muted, fontSize: 11 },
};
