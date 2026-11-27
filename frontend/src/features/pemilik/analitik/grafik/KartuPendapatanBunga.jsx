import { useId } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { KartuAnalitik } from '../KartuAnalitik';
import { catatan } from '../catatan';
import {
  angka,
  bulanPendek,
  juta,
  namaBulan,
  rentangBulan,
  rupiah,
  skalaSumbu,
  waktuBatas,
} from '../format';
import { WARNA, sumbu } from './gaya';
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
 * "*" dan titik berlubang; tertinggi/terendah/rata-rata dari API sudah tanpa bulan itu.
 * Garis tergambar dari kiri saat data tampil (opsiAnimasi).
 */
function Grafik({ d }) {
  const idGradasi = useId();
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
  const { bawah, atas, ticks } = skalaSumbu(Math.min(...nilai), Math.max(...nilai));

  const titik = ({ cx, cy, index }) => {
    if (data[index]?.belumLengkap)
      return (
        <circle
          key={index}
          cx={cx}
          cy={cy}
          r={4}
          fill="#fff"
          stroke={WARNA.abuTua}
          strokeWidth={2}
        />
      );
    const w = warnaTitik(data[index]);
    if (!w) return <g key={index} />;
    return <circle key={index} cx={cx} cy={cy} r={4.5} fill={w} stroke="#fff" strokeWidth={2} />;
  };
  const label = ({ x, y, index }) => {
    const b = data[index];
    const w = warnaTitik(b);
    if (!w) return null;
    const naik = w === WARNA.baik;
    return (
      <text
        x={x}
        y={naik ? y - 10 : y + 18}
        textAnchor="middle"
        className="font-heading"
        fontSize={12}
        fontWeight={700}
        fill={w}
      >
        {angka(b.nilai, 1)}
      </text>
    );
  };

  return (
    <>
      {d.rata_rata != null && (
        <p className="mb-1 flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
          <span className="w-3 border-t border-dashed border-muted-foreground" />
          rata-rata {angka(d.rata_rata / 1e6, 1)}
        </p>
      )}
      <ResponsiveContainer width="100%" height={200}>
        <AreaChart data={data} margin={{ top: 18, right: 4, bottom: 0, left: -24 }}>
          <defs>
            <linearGradient id={idGradasi} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={WARNA.abuTua} stopOpacity={0.28} />
              <stop offset="1" stopColor={WARNA.abuTua} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={WARNA.garis} />
          <XAxis dataKey="nama" {...sumbu} interval={0} tick={{ ...sumbu.tick, fontSize: 10 }} />
          <YAxis
            {...sumbu}
            domain={[bawah, atas]}
            ticks={ticks}
            tickFormatter={(v) => angka(v, Number.isInteger(v) ? 0 : 1)}
          />
          {d.rata_rata != null && (
            <ReferenceLine y={d.rata_rata / 1e6} stroke={WARNA.muted} strokeDasharray="4 3" />
          )}
          <Tooltip
            content={<TooltipGrafik seri={SERI_TOOLTIP} detail={detailTooltip} />}
            isAnimationActive={false}
          />
          <Area
            dataKey="nilai"
            stroke={WARNA.abuTua}
            strokeWidth={2}
            fill={`url(#${idGradasi})`}
            dot={titik}
            activeDot={false}
            {...opsiAnimasi(kurangiGerak, 0, selesai)}
            onAnimationEnd={tandaiSelesai}
          >
            <LabelList content={label} />
          </Area>
        </AreaChart>
      </ResponsiveContainer>
    </>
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
          : `Juta rupiah, ${rentangBulan(d.periode.dari, d.periode.sampai)} · bayar bunga + bunga saat tebus` +
            (d.periode.sementara
              ? ` · * ${bulanPendek(d.periode.sampai)} belum lengkap (s.d. ${waktuBatas(d.periode)})`
              : '')
      }
      saran={catatan.pendapatanBunga}
      hasil={hasil}
      className={className}
    >
      {(d) => (d.per_bulan.length === 1 ? <SatuBulan d={d} /> : <Grafik d={d} />)}
    </KartuAnalitik>
  );
}
