import { createElement, useCallback, useState } from 'react';
import { Tooltip } from 'recharts';
import { opsiAnimasi } from './animasi.js';
import { LAPISAN_TOOLTIP, WARNA } from './gaya';
import { TooltipGrafik } from './TooltipGrafik';
import { useAnimasiMasuk } from './useAnimasiMasuk';
import { useKurangiGerak } from './useKurangiGerak';

/**
 * Pengaturan bersama grafik analitik yang meniru gambar notebook: sumbu tipis tanpa garis tepi,
 * garis kisi abu, garis rata-rata putus-putus, tooltip, dan animasi masuk.
 * Komponen tampilan (Angka) ada di dasar.jsx.
 */

export const SUMBU = {
  axisLine: false,
  tickLine: false,
  tick: { fontSize: 11, fill: WARNA.muted },
};
export const GRID = { stroke: WARNA.garis };
export const sumbuPersen = (v) => `${v}%`;
export const GARIS_RATA = { stroke: WARNA.muted, strokeDasharray: '4 4', strokeWidth: 1 };
// Ujung batang membulat 4 px di sisi nilai (kolom: atas, batang mendatar: kanan).
export const UJUNG_ATAS = [4, 4, 0, 0];
export const UJUNG_KANAN = [0, 4, 4, 0];

/**
 * Lebar grafik dari ResponsiveContainer (onResize), untuk merapatkan label di layar sempit (HP).
 * 0 = belum diukur; anggap lebar.
 * @returns {[number, (lebar: number) => void]}
 */
export function useLebar() {
  const [lebar, setLebar] = useState(0);
  const ukur = useCallback((w) => setLebar(Math.round(w)), []);
  return [lebar, ukur];
}

/** Cari baris lewat nama (label Recharts bisa memakai indeks lama saat jumlah batang berubah). */
export const cari = (data, nama) => data.find((b) => b.nama === nama);

/** Tooltip bersama (dipanggil sebagai fungsi agar Recharts melihat elemen Tooltip langsung). */
export const tooltip = (seri, detail) =>
  createElement(Tooltip, {
    content: createElement(TooltipGrafik, { seri, detail }),
    cursor: { fill: 'var(--border)', opacity: 0.4 },
    isAnimationActive: false,
    wrapperStyle: LAPISAN_TOOLTIP,
  });

/**
 * Animasi masuk untuk satu grafik: `animasi(terakhir)` → props Bar/Line. `terakhir` = seri yang
 * menandai animasi selesai (cukup satu; semua seri mulai dan selesai bersamaan).
 * `kunci` = bentuk grafik (mis. jumlah batang); lihat useAnimasiMasuk dan opsiAnimasi.
 * Grafik juga beranimasi lagi saat periode baru selesai dimuat, karena KartuAnalitik membuat
 * ulang isinya (lihat useKunciTampil).
 */
export function useAnimasi(kunci) {
  const kurangiGerak = useKurangiGerak();
  const { selesai, tandaiSelesai } = useAnimasiMasuk(kunci);
  return (terakhir = true) => ({
    ...opsiAnimasi(kurangiGerak, selesai),
    onAnimationEnd: terakhir ? tandaiSelesai : undefined,
  });
}
