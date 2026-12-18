import { memo } from 'react';
import {
  Bar,
  BarChart,
  Cell,
  CartesianGrid,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import { KartuAnalitik, Legenda } from '../KartuAnalitik';
import { angka, juta, namaBulan, rupiah, waktuBatas } from '../format';
import { Angka } from './dasar';
import {
  cari,
  GARIS_RATA,
  GRID,
  SUMBU,
  tooltip,
  UJUNG_ATAS,
  useAnimasi,
  useLebar,
  klikBatang,
  latarSorot,
  redup,
} from './bersama.js';
import { WARNA } from './gaya';
import { keterangan, labelSumbuBulan, skalaLabel } from './notebook.js';

const SERI = [
  { kunci: 'bayar_bunga', judul: 'Bayar bunga bulanan', warna: WARNA.gelap },
  { kunci: 'bunga_tebus', judul: 'Bunga saat penebusan', warna: WARNA.lime },
];
const SERI_TOOLTIP = [
  ...SERI.map((s) => ({ kunci: s.kunci, judul: s.judul, format: rupiah })),
  { kunci: 'total', judul: 'Total', format: rupiah },
];
const CELAH = { stroke: '#fff', strokeWidth: 1 };

/** Satu bulan: angka total + rincian, karena grafik satu batang tidak berguna. */
function SatuBulan({ d }) {
  const b = d.per_bulan[0];
  return (
    <div className="flex h-full flex-col justify-center gap-2 py-4">
      <p className="font-heading text-3xl font-bold">{juta(b.total, 1)}</p>
      <dl className="space-y-1 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Bayar bunga bulanan</dt>
          <dd className="font-semibold tabular-nums">{rupiah(b.bayar_bunga)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Bunga saat penebusan</dt>
          <dd className="font-semibold tabular-nums">{rupiah(b.bunga_tebus)}</dd>
        </div>
      </dl>
    </div>
  );
}

/** Nama bulan, dengan tahun di bawah bulan pertama dan Januari. */
function TickBulan({ x, y, payload, data, ukuran }) {
  const b = cari(data, payload.value);
  return (
    <text x={x} y={y} textAnchor="middle" fontSize={ukuran} fill={WARNA.muted}>
      <tspan x={x} dy="0.9em">
        {payload.value}
      </tspan>
      {b?.tahun && (
        <tspan x={x} dy="1.2em">
          {b.tahun}
        </tspan>
      )}
    </text>
  );
}

/**
 * Batang bertumpuk per bulan (juta rupiah). Angka hanya di bulan tertinggi dan terendah; bulan
 * berjalan (belum lengkap) ditandai "*" (warnanya tetap). Tertinggi/terendah/rata-rata dari API
 * sudah tanpa bulan itu.
 */
const Grafik = memo(function Grafik({ d, sorot }) {
  const animasi = useAnimasi(d.per_bulan.length);
  const [lebar, ukur] = useLebar();
  const jatah = lebar > 0 ? lebar / Math.max(d.per_bulan.length, 1) : 40;
  const akhir = d.per_bulan.length - 1;
  const adaTanda = d.tertinggi && d.tertinggi.bulan !== d.terendah.bulan;
  const data = d.per_bulan.map((b, i) => {
    const belum = d.periode.sementara && i === akhir;
    const label = labelSumbuBulan(b.bulan, i);
    return {
      kunci: b.bulan,
      nama: label.bulan + (belum ? '*' : ''),
      tahun: label.tahun,
      judulTooltip: namaBulan(b.bulan) + (belum ? ' (belum lengkap)' : ''),
      bayar_bunga: b.bayar_bunga,
      bunga_tebus: b.bunga_tebus,
      juta_bayar: b.bayar_bunga / 1e6,
      juta_tebus: b.bunga_tebus / 1e6,
      total: b.total,
      tanda: adaTanda && (b.bulan === d.tertinggi.bulan || b.bulan === d.terendah.bulan),
    };
  });
  const { atas, ticks } = skalaLabel(Math.max(...data.map((b) => b.total / 1e6)), 4, 0.12);
  const rata = d.rata_rata != null ? d.rata_rata / 1e6 : null;

  return (
    <>
      <Legenda
        className="mb-3"
        butir={[
          ...SERI.map((s) => ({ label: s.judul, warna: s.warna })),
          ...(rata != null
            ? [{ label: `Rata-rata ${juta(d.rata_rata)}`, warna: WARNA.muted, putus: true }]
            : []),
        ]}
      />
      <ResponsiveContainer width="100%" height={244} onResize={ukur}>
        <BarChart
          data={data}
          margin={{ top: 16, right: 0, bottom: 0, left: 0 }}
          barCategoryGap="24%"
          {...klikBatang(data, sorot)}
        >
          <CartesianGrid vertical={false} {...GRID} />
          {latarSorot(data, sorot)}
          <XAxis
            dataKey="nama"
            interval={0}
            height={34}
            axisLine={{ stroke: WARNA.garis }}
            tickLine={false}
            tick={<TickBulan data={data} ukuran={jatah >= 30 ? 11 : 10} />}
          />
          <YAxis
            domain={[0, atas]}
            ticks={ticks}
            width={44}
            tickFormatter={(v) => `${v} jt`}
            {...SUMBU}
          />
          {tooltip(SERI_TOOLTIP)}
          {rata != null && <ReferenceLine y={rata} {...GARIS_RATA} />}
          {SERI.map((s, i) => {
            const terakhir = i === SERI.length - 1;
            return (
              <Bar
                key={s.kunci}
                dataKey={i === 0 ? 'juta_bayar' : 'juta_tebus'}
                stackId="bulan"
                fill={s.warna}
                radius={terakhir ? UJUNG_ATAS : 0}
                {...CELAH}
                {...animasi(terakhir)}
              >
                {data.map((b) => (
                  <Cell key={b.nama} fillOpacity={redup(sorot, b)} />
                ))}
                {terakhir && (
                  <LabelList
                    dataKey="nama"
                    content={({ x, y, width, value }) => {
                      const b = cari(data, value);
                      if (!b?.tanda) return null;
                      return (
                        <Angka x={x + width / 2} y={y - 6} sorot>
                          {angka(b.total / 1e6, 1)}
                        </Angka>
                      );
                    }}
                  />
                )}
              </Bar>
            );
          })}
        </BarChart>
      </ResponsiveContainer>
    </>
  );
});

/**
 * BQ-03, isi grafik mengikuti notebook: pendapatan bunga per bulan, batang bertumpuk bayar
 * bunga + bunga saat penebusan, dengan garis rata-rata.
 */
export function KartuPendapatanBunga({ hasil, className }) {
  return (
    <KartuAnalitik
      judul="Pendapatan Bunga per Bulan"
      keterangan={(d) =>
        d.per_bulan.length === 1
          ? 'Bayar bunga bulanan + bunga saat penebusan' +
            (d.periode.sementara ? `, s.d. ${waktuBatas(d.periode)}` : '')
          : keterangan.pendapatanBunga(d)
      }
      // Satu bulan tampil sebagai angka, tanpa batang yang bisa diklik.
      rincian={{ bagian: 'pendapatan-bunga', petunjuk: hasil.data?.per_bulan.length !== 1 }}
      hasil={hasil}
      className={className}
    >
      {(d, sorot) =>
        d.per_bulan.length === 1 ? <SatuBulan d={d} /> : <Grafik d={d} sorot={sorot} />
      }
    </KartuAnalitik>
  );
}
