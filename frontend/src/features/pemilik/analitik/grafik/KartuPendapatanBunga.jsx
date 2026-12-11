import {
  Area,
  ComposedChart,
  LabelList,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { KartuAnalitik } from '../KartuAnalitik';
import { catatan } from '../catatan';
import { bulanPendek, juta, namaBulan, rupiah, skalaSumbu, waktuBatas } from '../format';
import { LAPISAN_TOOLTIP, WARNA } from './gaya';
import { opsiAnimasi } from './animasi.js';
import { TooltipGrafik } from './TooltipGrafik';
import { useAnimasiMasuk } from './useAnimasiMasuk';
import { useKurangiGerak } from './useKurangiGerak';

const SERI_TOOLTIP = [{ kunci: 'total', judul: 'Total', format: rupiah }];
const detailTooltip = (b) =>
  `Bayar bunga ${rupiah(b.bayar_bunga)} · Bunga saat tebus ${rupiah(b.bunga_tebus)}`;

/** Satu bulan: angka total + rincian, karena grafik satu titik tidak berguna. */
function SatuBulan({ d }) {
  const b = d.per_bulan[0];
  return (
    <div className="flex h-full flex-col justify-center gap-2 py-4">
      <p className="font-heading text-3xl font-bold">{juta(b.total, 1)}</p>
      <dl className="space-y-1 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Bayar bunga</dt>
          <dd className="font-semibold tabular-nums">{rupiah(b.bayar_bunga)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Bunga saat tebus</dt>
          <dd className="font-semibold tabular-nums">{rupiah(b.bunga_tebus)}</dd>
        </div>
      </dl>
    </div>
  );
}

/**
 * BQ-03: pendapatan bunga per bulan dalam juta rupiah. Bulan berjalan (belum lengkap) ditandai
 * "*" dan titik abu; tertinggi/terendah/rata-rata dari API sudah tanpa bulan itu.
 * Garis tergambar dari kiri saat data tampil (opsiAnimasi).
 */
function Grafik({ d }) {
  const kurangiGerak = useKurangiGerak();
  const { selesai, tandaiSelesai } = useAnimasiMasuk(d.per_bulan.length);
  const akhir = d.per_bulan.length - 1;
  const data = d.per_bulan.map((b, i) => {
    const belumLengkap = d.periode.sementara && i === akhir;
    return {
      nama: bulanPendek(b.bulan) + (belumLengkap ? '*' : ''),
      judulTooltip: namaBulan(b.bulan) + (belumLengkap ? ' (belum lengkap)' : ''),
      bulan: b.bulan,
      nilai: b.total / 1e6,
      total: b.total,
      bayar_bunga: b.bayar_bunga,
      bunga_tebus: b.bunga_tebus,
      belumLengkap,
    };
  });
  // Tertinggi sama dengan terendah (satu bulan lengkap) atau tidak ada: tidak ditandai.
  const sorot = d.tertinggi && d.tertinggi.bulan !== d.terendah.bulan;
  // b bisa kosong sesaat bila Recharts masih memakai indeks data lama.
  const warnaTitik = (b) =>
    !sorot || !b
      ? null
      : b.bulan === d.tertinggi.bulan
        ? WARNA.baik
        : b.bulan === d.terendah.bulan
          ? WARNA.jelek
          : null;
  const nilai = data.map((b) => b.nilai);
  const { bawah, atas } = skalaSumbu(Math.min(...nilai), Math.max(...nilai));

  const titik = ({ cx, cy, index }) => {
    const b = data[index];
    const w = warnaTitik(b);
    const belum = b?.belumLengkap;
    return (
      <circle
        key={index}
        cx={cx}
        cy={cy}
        r={4}
        fill={w ?? '#fff'}
        stroke={w ?? (belum ? WARNA.abuTua : WARNA.baik)}
        strokeWidth={2}
      />
    );
  };
  const label = ({ x, y, index }) => {
    const b = data[index];
    const w = warnaTitik(b);
    if (!w) return null;
    // Label di ujung kiri/kanan digeser ke dalam agar tidak terpotong.
    const anchor = index === 0 ? 'start' : index === akhir ? 'end' : 'middle';
    const geser = index === 0 ? -4 : index === akhir ? 4 : 0;
    return (
      <text x={x + geser} y={y - 10} textAnchor={anchor} fontSize={12} fontWeight={600} fill={w}>
        {juta(b.total, 1)}
      </text>
    );
  };
  const labelRata = ({ viewBox }) => (
    <text x={viewBox.x} y={viewBox.y + 14} fontSize={12} fontWeight={500} fill={WARNA.muted}>
      Rata-rata {juta(d.rata_rata, 1)}
    </text>
  );

  return (
    <ResponsiveContainer width="100%" height={220}>
      <ComposedChart data={data} margin={{ top: 26, right: 14, bottom: 0, left: 14 }}>
        <XAxis
          dataKey="nama"
          axisLine={{ stroke: WARNA.garis }}
          tickLine={false}
          interval={0}
          tick={TickBulan}
        />
        <YAxis hide domain={[bawah, atas]} />
        <Tooltip
          content={<TooltipGrafik seri={SERI_TOOLTIP} detail={detailTooltip} />}
          isAnimationActive={false}
          wrapperStyle={LAPISAN_TOOLTIP}
        />
        <Area
          dataKey="nilai"
          stroke="none"
          fill={WARNA.hijauPucat}
          fillOpacity={1}
          activeDot={false}
          {...opsiAnimasi(kurangiGerak, 0, selesai)}
        />
        {d.rata_rata != null && (
          <ReferenceLine
            y={d.rata_rata / 1e6}
            stroke={WARNA.abuTua}
            strokeDasharray="4 3"
            label={labelRata}
          />
        )}
        <Line
          dataKey="nilai"
          stroke={WARNA.baik}
          strokeWidth={2}
          dot={titik}
          activeDot={false}
          {...opsiAnimasi(kurangiGerak, 0, selesai)}
          onAnimationEnd={tandaiSelesai}
        >
          <LabelList content={label} />
        </Line>
      </ComposedChart>
    </ResponsiveContainer>
  );
}

/** Nama bulan di sumbu bawah; dikecilkan bertahap bila jatah tiap bulan sempit (12 bulan di HP). */
function TickBulan({ x, y, payload, width, visibleTicksCount }) {
  // Titik pertama & terakhir di ujung sumbu, jadi jarak antarbulan = lebar / (jumlah - 1).
  // Ambang dari lebar "Nov" + "Des*" agar tetap berjarak ±2 px.
  const jatah = width / Math.max(visibleTicksCount - 1, 1);
  const ukuran = jatah >= 26.5 ? 12 : jatah >= 24.5 ? 11 : 10;
  return (
    <text
      x={x}
      y={y}
      dy="0.71em"
      textAnchor="middle"
      fontSize={ukuran}
      fontWeight={500}
      fill={WARNA.muted}
    >
      {payload.value}
    </text>
  );
}

export function KartuPendapatanBunga({ hasil, className }) {
  return (
    <KartuAnalitik
      judul="Pendapatan Bunga per Bulan"
      keterangan={(d) =>
        d.per_bulan.length === 1
          ? `${namaBulan(d.periode.sampai)} · bayar bunga + bunga saat tebus` +
            (d.periode.sementara ? ` · s.d. ${waktuBatas(d.periode)}` : '')
          : 'Juta rupiah · bayar bunga + bunga saat tebus' +
            (d.periode.sementara ? ` · * ${bulanPendek(d.periode.sampai)} belum lengkap` : '')
      }
      saran={catatan.pendapatanBunga}
      hasil={hasil}
      className={className}
    >
      {(d) => (d.per_bulan.length === 1 ? <SatuBulan d={d} /> : <Grafik d={d} />)}
    </KartuAnalitik>
  );
}
