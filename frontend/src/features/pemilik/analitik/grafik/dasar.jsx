import { WARNA } from './gaya';

/**
 * Label angka di grafik analitik. Aturannya sama di semua kartu supaya rapi:
 * - satu angka per batang/titik, berhuruf angka (Space Grotesk);
 * - warna teks selalu tinta: yang disorot hitam tebal, sisanya abu (warna seri hanya di batang);
 * - tepi putih tipis supaya tetap terbaca di atas garis kisi atau garis rata-rata.
 * Pengaturan sumbu, tooltip, dan animasi ada di bersama.js.
 */
/** Nama kategori di sumbu batang mendatar: satu baris, rata kanan (Recharts memecah nama panjang). */
export function TickNama({ x, y, payload }) {
  return (
    <text x={x} y={y} textAnchor="end" dominantBaseline="central" fontSize={12} fill={WARNA.ink}>
      {payload.value}
    </text>
  );
}

export function Angka({
  x,
  y,
  children,
  sorot = false,
  ukuran = 11,
  anchor = 'middle',
  baseline = 'auto',
}) {
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      dominantBaseline={baseline}
      fontSize={ukuran}
      fontWeight={sorot ? 700 : 500}
      fontFamily="var(--font-heading)"
      fill={sorot ? WARNA.ink : WARNA.muted}
      stroke="#fff"
      strokeWidth={2.5}
      strokeLinejoin="round"
      paintOrder="stroke"
      style={{ fontVariantNumeric: 'tabular-nums' }}
    >
      {children}
    </text>
  );
}
