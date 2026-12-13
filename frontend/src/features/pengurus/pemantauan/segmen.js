// Tab Pemantauan dan filter kecil di dalamnya. Semua dibaca dari ?penanda= di URL.
// - "jatuh_tempo" = mendekati jatuh tempo + menunggak (sudah melewati jatuh tempo).
// - "batas_lelang" = mendekati + melewati batas lelang.
// - "dilelang" = tab Lelang (daftar terpisah, GET /pemantauan/lelang).
// Nilai penanda tunggal (mis. ?penanda=menunggak dari Beranda) membuka tab grupnya dengan
// filter kecil sudah terpilih. Daftar gadai aktif selalu diambil utuh lalu disaring di halaman,
// supaya angka tiap filter ikut saringan lain dan ganti filter tidak memuat ulang.

export const SEGMEN = [
  ['', 'Semua aktif'],
  ['jatuh_tempo', 'Jatuh tempo'],
  ['batas_lelang', 'Batas lelang'],
  ['dilelang', 'Lelang'],
];

/** Filter kecil per tab grup: [penanda back-end, label]. */
export const GRUP = {
  jatuh_tempo: [
    ['mendekati_jatuh_tempo', 'Mendekati'],
    ['menunggak', 'Melewati'],
  ],
  batas_lelang: [
    ['mendekati_lelang', 'Mendekati'],
    ['siap_lelang', 'Melewati'],
  ],
};

/** Dua bagian tab Lelang: [status, label]. Dilelang = menunggu terjual (perlu ditindak). */
export const BAGIAN_LELANG = [
  ['dilelang', 'Dilelang'],
  ['terjual', 'Terjual'],
];

/** Status pembayaran di tabel & pop up: [label, warna teks]. Kontras teks ≥ 4,5:1 di putih. */
const TEKS_PENANDA = {
  siap_lelang: ['Melewati batas lelang', 'text-[#912018]'],
  mendekati_lelang: ['Mendekati batas lelang', 'text-[#dc2626]'],
  menunggak: ['Menunggak', 'text-[#dc2626]'],
  mendekati_jatuh_tempo: ['Mendekati jatuh tempo', 'text-[#b54708]'],
};
const TEKS_LANCAR = ['Lancar', 'text-[#067647]'];

/** Penanda back-end (null = lancar) → [label, warna teks]. */
export const teksPenanda = (penanda) => TEKS_PENANDA[penanda] ?? TEKS_LANCAR;

/**
 * Baca ?penanda= menjadi tab aktif dan filter kecil terpilih. Nilai yang tidak dikenal = Semua aktif.
 * @param {string|null} penanda
 * @returns {{ tab: string, sub: string }}
 */
export function bacaPenanda(penanda) {
  const p = penanda ?? '';
  if (GRUP[p] || p === 'dilelang') return { tab: p, sub: '' };
  const grup = Object.keys(GRUP).find((g) => GRUP[g].some(([n]) => n === p));
  return grup ? { tab: grup, sub: p } : { tab: '', sub: '' };
}

/**
 * Saring daftar untuk tab grup. Tab lain dikembalikan apa adanya.
 * @returns {{ isiGrup: object[], daftar: object[], jumlah: Record<string, number> }}
 *   isiGrup = semua gadai di tab ini, daftar = setelah filter kecil, jumlah = per penanda.
 */
export function saringGrup(data, tab, sub) {
  const pilihan = GRUP[tab];
  if (!pilihan) return { isiGrup: data, daftar: data, jumlah: {} };
  const isiGrup = data.filter((t) => pilihan.some(([n]) => n === t.penanda));
  const jumlah = Object.fromEntries(
    pilihan.map(([n]) => [n, isiGrup.filter((t) => t.penanda === n).length]),
  );
  return { isiGrup, daftar: sub ? isiGrup.filter((t) => t.penanda === sub) : isiGrup, jumlah };
}

/** Nama filter penanda untuk kalimat, mis. "Melewati jatuh tempo" atau "Batas lelang". */
export function namaPenanda(tab, sub) {
  const label = SEGMEN.find(([k]) => k && k === tab)?.[1];
  if (!label) return '';
  const subLabel = GRUP[tab]?.find(([n]) => n === sub)?.[1];
  return subLabel ? `${subLabel} ${label.toLowerCase()}` : label;
}
