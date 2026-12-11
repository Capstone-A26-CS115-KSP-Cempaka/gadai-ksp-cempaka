/** Pilihan saringan jatuh tempo (FR-11) untuk SaringanGadai, Pemantauan, dan Transaksi pemilik. */

export const PILIHAN_TEMPO = [
  ['', 'Semua jatuh tempo'],
  ['lewat', 'Sudah lewat'],
  ['7', '7 hari ke depan'],
  ['30', '30 hari ke depan'],
  ['bulan', 'Bulan ini'],
];

const hariWib = (geser = 0) =>
  new Date(Date.now() + 7 * 3600_000 + geser * 86_400_000).toISOString().slice(0, 10);

/** Kode pilihan → { jatuh_tempo_dari, jatuh_tempo_sampai } (YYYY-MM-DD WIB). */
export function rentangTempo(kode) {
  if (kode === 'lewat') return { jatuh_tempo_sampai: hariWib(-1) };
  if (kode === '7' || kode === '30') {
    return { jatuh_tempo_dari: hariWib(), jatuh_tempo_sampai: hariWib(Number(kode)) };
  }
  if (kode === 'bulan') {
    const [t, b] = hariWib().split('-').map(Number);
    const akhir = new Date(Date.UTC(t, b, 0)).toISOString().slice(0, 10);
    return { jatuh_tempo_dari: `${hariWib().slice(0, 7)}-01`, jatuh_tempo_sampai: akhir };
  }
  return {};
}
