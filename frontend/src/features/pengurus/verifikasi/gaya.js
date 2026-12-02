// Warna dari Figma (System Design) untuk halaman verifikasi.
// shortcut: hex ditaruh lokal karena token di styles/index.css milik bersama; pindahkan ke token setelah tim menyamakan index.css dengan Figma.
export const warna = {
  lime: 'bg-[#b6f24a] text-[#0e2a1a] hover:brightness-95',
  gelap: 'bg-[#0e2a1a] text-white',
  soft: 'bg-[#f5f7f6] text-[#101828] hover:bg-[#eceeed]',
  danger: 'bg-[#dc2626] text-white hover:brightness-95',
};

// Tombol pill 44 px (komponen "Button" di Figma).
export const pill =
  'inline-flex h-11 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold transition disabled:pointer-events-none disabled:opacity-60';

export const kartu = 'rounded-3xl bg-white p-5';

/**
 * Ukuran huruf angka di kartu statistik menurut panjang teks, supaya nominal panjang
 * (mis. "Rp 125.000.000") tetap muat di kartu sempit dan tidak keluar dari section.
 * @param {string|number} teks
 * @param {'besar'|'sedang'} [skala] besar = kartu ringkasan (≈20 px), sedang = panel samping (≈16 px)
 */
export function ukuranAngka(teks, skala = 'besar') {
  const n = String(teks).length;
  if (skala === 'sedang') return n > 12 ? 'text-sm' : 'text-base';
  return n > 14 ? 'text-base' : n > 11 ? 'text-lg' : 'text-xl';
}
