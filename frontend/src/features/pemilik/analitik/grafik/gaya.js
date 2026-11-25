// Warna grafik analitik: hijau untuk kondisi baik, merah untuk perlu perhatian, sisanya abu.
export const WARNA = {
  baik: '#059638',
  jelek: '#DC2626',
  waspada: '#D97706',
  gelap: '#0E2A1A', // menonjolkan data tanpa arti baik atau buruk
  abu: '#D0D5DD',
  pucat: '#E4E7EC',
  abuTua: '#667085',
  muda: '#EEF0F2',
  ink: '#101828',
  muted: '#667085',
  garis: '#E4E7EC',
};

export const sumbu = {
  axisLine: false,
  tickLine: false,
  tick: { fill: WARNA.muted, fontSize: 11 },
};
