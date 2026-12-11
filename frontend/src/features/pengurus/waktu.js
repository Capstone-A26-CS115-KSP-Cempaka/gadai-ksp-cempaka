const jam = new Intl.DateTimeFormat('id-ID', {
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Asia/Jakarta',
});
const tanggal = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Jakarta',
});
// Tanggal kalender WIB sebagai "YYYY-MM-DD" untuk membandingkan hari.
const hariWib = (d) => new Date(d.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);

/**
 * Kolom WAKTU Aktivitas Terbaru (Figma): "Hari ini, 10.12 WIB", "Kemarin, 15.02 WIB", lainnya "1 Des, 08.00 WIB".
 * @param {string} iso waktu UTC dari API
 * @param {Date} [sekarang]
 */
export function waktuAktivitas(iso, sekarang = new Date()) {
  const d = new Date(iso);
  const hari = hariWib(d);
  const kemarin = new Date(sekarang.getTime() - 24 * 3600 * 1000);
  const awalan =
    hari === hariWib(sekarang)
      ? 'Hari ini'
      : hari === hariWib(kemarin)
        ? 'Kemarin'
        : tanggal.format(d);
  return `${awalan}, ${jam.format(d)} WIB`;
}

/**
 * Sisa waktu sesi Pesan Anggota: "1 j 25 m", "12 m", atau "habis".
 * @param {string} iso berakhir_pada dari API
 * @param {Date} [sekarang]
 */
export function sisaWaktu(iso, sekarang = new Date()) {
  const menit = Math.ceil((new Date(iso) - sekarang) / 60_000);
  if (menit <= 0) return 'habis';
  const jam = Math.floor(menit / 60);
  return jam ? `${jam} j ${menit % 60} m` : `${menit} m`;
}

/** Daftar "YYYY-MM-DD" dari `hariIni` mundur `hari` hari (pilihan PilihTanggal). */
export function daftarTanggal(hariIni, hari) {
  const awal = new Date(`${hariIni}T00:00:00Z`).getTime();
  return Array.from({ length: hari }, (_, i) =>
    new Date(awal - i * 86_400_000).toISOString().slice(0, 10),
  );
}
