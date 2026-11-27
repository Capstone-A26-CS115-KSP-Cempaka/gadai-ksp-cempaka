import {
  Bar,
  BarChart,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { opsiAnimasi } from './animasi.js';
import { WARNA } from './gaya';
import { TooltipGrafik } from './TooltipGrafik';
import { useAnimasiMasuk } from './useAnimasiMasuk';
import { useKurangiGerak } from './useKurangiGerak';

// Grafik batang bersama. Setiap batang diatur lewat seri (kunci, warna, label, tebal, judul,
// format), dan baris bisa ditandai redup agar namanya ikut memudar. Disorot → tooltip berisi
// angka persis (seri.judul + seri.format) dan detail(baris) opsional.
// key={data.length}: grafik dibuat ulang bila jumlah batang berubah agar Recharts tidak
// memakai posisi label/sumbu dari data lama (memicu galat saat rentang 6 → 3 bulan).
// Batang tumbuh dari kosong saat grafik pertama kali muncul (opsiAnimasi + useAnimasiMasuk);
// setelah itu tanpa animasi agar label tidak berkedip saat pembaruan latar.

function warnaLabel(warnaBatang, tebal) {
  if (!tebal) return WARNA.muted;
  return warnaBatang === WARNA.abuTua || warnaBatang === WARNA.abu ? WARNA.ink : warnaBatang;
}

function labelBatang(data, seri, arah) {
  return function Label({ x, y, width, height, index }) {
    const b = data[index];
    // Saat jumlah batang berubah (mis. 6 → 3 bulan), Recharts sempat memakai indeks lama.
    if (!b) return null;
    const teks = seri.label?.(b);
    if (!teks) return null;
    const tebal = seri.tebal?.(b) ?? true;
    const props = {
      className: 'font-heading',
      fontSize: 11,
      fontWeight: tebal ? 700 : 400,
      fill: warnaLabel(seri.warna(b), tebal),
    };
    if (arah === 'h')
      return (
        <text x={x + width + 4} y={y + height / 2} dominantBaseline="central" {...props}>
          {teks}
        </text>
      );
    return (
      <text x={x + width / 2} y={y - 4} textAnchor="middle" {...props}>
        {teks}
      </text>
    );
  };
}

function tickNama(data, arah) {
  return function Tick({ x, y, payload }) {
    const fill = data[payload.index]?.redup ? WARNA.muted : WARNA.ink;
    if (arah === 'h')
      return (
        <text x={x - 6} y={y} dy={4} textAnchor="end" fontSize={11} fill={fill}>
          {payload.value}
        </text>
      );
    return (
      <text x={x} y={y} dy={12} textAnchor="middle" fontSize={11} fill={fill}>
        {payload.value}
      </text>
    );
  };
}

/** Batang mendatar. Tinggi grafik menyesuaikan jumlah baris dan ruang kanan untuk label angka. */
export function BatangH({ data, seri, detail, lebarNama = 104, tinggiBaris = 22, kanan = 72 }) {
  const kurangiGerak = useKurangiGerak();
  const { selesai, tandaiSelesai } = useAnimasiMasuk(data.length);
  return (
    <ResponsiveContainer width="100%" height={data.length * tinggiBaris * seri.length}>
      <BarChart
        key={data.length}
        data={data}
        layout="vertical"
        margin={{ top: 0, right: kanan, bottom: 0, left: 0 }}
        barGap={2}
        barCategoryGap={seri.length > 1 ? '22%' : '28%'}
      >
        <XAxis type="number" hide domain={[0, 'dataMax']} />
        <YAxis
          type="category"
          dataKey="nama"
          width={lebarNama}
          axisLine={false}
          tickLine={false}
          interval={0}
          tick={tickNama(data, 'h')}
        />
        <Tooltip
          content={<TooltipGrafik seri={seri} detail={detail} />}
          cursor={{ fill: 'var(--border)', opacity: 0.4 }}
          isAnimationActive={false}
        />
        {seri.map((s, urutan) => (
          <Bar
            key={s.kunci}
            dataKey={s.kunci}
            radius={2}
            minPointSize={2}
            {...opsiAnimasi(kurangiGerak, urutan, selesai)}
            onAnimationEnd={urutan === seri.length - 1 ? tandaiSelesai : undefined}
          >
            {data.map((b) => (
              <Cell key={b.nama} fill={s.warna(b)} />
            ))}
            <LabelList content={labelBatang(data, s, 'h')} />
          </Bar>
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Batang tegak. Ruang atas disisakan agar label angka di atas batang tidak terpotong. */
export function BatangV({ data, seri, detail, tinggi = 220, lebarBatang }) {
  const kurangiGerak = useKurangiGerak();
  const { selesai, tandaiSelesai } = useAnimasiMasuk(data.length);
  return (
    <ResponsiveContainer width="100%" height={tinggi}>
      <BarChart
        key={data.length}
        data={data}
        margin={{ top: 20, right: 0, bottom: 0, left: 0 }}
        barGap={4}
      >
        <XAxis
          dataKey="nama"
          axisLine={{ stroke: WARNA.garis }}
          tickLine={false}
          interval={0}
          tick={tickNama(data, 'v')}
        />
        <YAxis hide domain={[0, 'dataMax']} />
        <Tooltip
          content={<TooltipGrafik seri={seri} detail={detail} />}
          cursor={{ fill: 'var(--border)', opacity: 0.4 }}
          isAnimationActive={false}
        />
        {seri.map((s, urutan) => (
          <Bar
            key={s.kunci}
            dataKey={s.kunci}
            radius={[3, 3, 0, 0]}
            barSize={lebarBatang}
            {...opsiAnimasi(kurangiGerak, urutan, selesai)}
            onAnimationEnd={urutan === seri.length - 1 ? tandaiSelesai : undefined}
          >
            {data.map((b) => (
              <Cell key={b.nama} fill={s.warna(b)} />
            ))}
            <LabelList content={labelBatang(data, s, 'v')} />
          </Bar>
        ))}
      </BarChart>
    </ResponsiveContainer>
  );
}
