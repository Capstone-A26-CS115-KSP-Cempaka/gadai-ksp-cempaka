import { useId } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import { KartuAnalitik } from '../KartuAnalitik';
import { angka, bulanPendek, juta } from '../format';
import { WARNA, sumbu } from './gaya';

/** BQ-03: pendapatan bunga per bulan dalam juta rupiah. */
function Grafik({ d }) {
  const idGradasi = useId();
  const data = d.per_bulan.map((b) => ({
    nama: bulanPendek(b.bulan),
    bulan: b.bulan,
    nilai: b.total / 1e6,
  }));
  // Kalau cuma satu bulan, tertinggi sama dengan terendah, jadi tidak ditandai.
  const sorot = data.length > 1;
  const warnaTitik = (b) =>
    !sorot
      ? null
      : b.bulan === d.tertinggi.bulan
        ? WARNA.baik
        : b.bulan === d.terendah.bulan
          ? WARNA.jelek
          : null;
  const nilai = data.map((b) => b.nilai);
  const bawah = Math.floor((Math.min(...nilai) - 2) / 10) * 10;
  const atas = Math.ceil((Math.max(...nilai) + 2) / 10) * 10;
  const ticks = [];
  for (let v = bawah; v <= atas; v += 10) ticks.push(v);

  const titik = ({ cx, cy, index }) => {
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
      <p className="mb-1 flex items-center justify-end gap-1.5 text-xs text-muted-foreground">
        <span className="w-3 border-t border-dashed border-muted-foreground" />
        rata-rata {angka(d.rata_rata / 1e6, 1)}
      </p>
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
          <YAxis {...sumbu} domain={[bawah, atas]} ticks={ticks} />
          <ReferenceLine y={d.rata_rata / 1e6} stroke={WARNA.muted} strokeDasharray="4 3" />
          <Area
            dataKey="nilai"
            stroke={WARNA.abuTua}
            strokeWidth={2}
            fill={`url(#${idGradasi})`}
            dot={titik}
            activeDot={false}
            isAnimationActive={false}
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
      saran={(d) =>
        d.total
          ? `Target ${juta(d.rata_rata, 0)}/bulan, lebih rendah untuk ${bulanPendek(d.terendah.bulan)}`
          : 'Belum ada pendapatan bunga'
      }
      hasil={hasil}
      className={className}
    >
      {(d) => <Grafik d={d} />}
    </KartuAnalitik>
  );
}
