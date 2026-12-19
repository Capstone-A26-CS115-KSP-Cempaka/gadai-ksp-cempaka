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
import { angka, persen, tanggalPendek } from '../format';
import { Angka } from './dasar';
import {
  cari,
  GRID,
  SUMBU,
  sumbuPersen,
  tooltip,
  UJUNG_KANAN,
  useAnimasi,
  klikBatang,
  latarSorot,
  redup,
} from './bersama.js';
import { WARNA } from './gaya';
import { keterangan, skalaLabel } from './notebook.js';

const SERI = [
  { kunci: 'menunggak', judul: 'Menunggak', warna: WARNA.waspada, rata: 'rata_menunggak_persen' },
  { kunci: 'dilelang', judul: 'Dilelang', warna: WARNA.jelek, rata: 'rata_dilelang_persen' },
];
const GARIS = { strokeDasharray: '4 4', strokeWidth: 1 };

/** Nama kecamatan dan jumlah transaksinya, rata kanan di samping batang. */
function TickKecamatan({ x, y, payload, data }) {
  const b = cari(data, payload.value);
  return (
    <text x={x - 8} y={y} textAnchor="end" fontSize={12}>
      <tspan x={x - 8} dy="-0.2em" fill={WARNA.ink}>
        {payload.value}
      </tspan>
      {b && (
        <tspan x={x - 8} dy="1.25em" fontSize={10} fill={WARNA.muted}>
          {angka(b.transaksi)} transaksi
        </tspan>
      )}
    </text>
  );
}

/**
 * Tunggakan dan lelang per kecamatan (minimal 10 anggota), isi grafik mengikuti notebook:
 * urut jumlah transaksi terbanyak (dari backend), batang menunggak amber dan dilelang merah,
 * rata-rata ditandai garis putus-putus berwarna sama. Angka di atas rata-rata ditebalkan.
 */
const Grafik = memo(function Grafik({ d, sorot }) {
  const animasi = useAnimasi(d.kecamatan.length);
  const data = d.kecamatan.map((k) => ({
    nama: k.kecamatan,
    menunggak: k.persen_menunggak,
    dilelang: k.persen_dilelang,
    anggota: k.anggota,
    transaksi: k.transaksi,
  }));
  const { atas, ticks } = skalaLabel(
    Math.max(...data.flatMap((b) => [b.menunggak ?? 0, b.dilelang ?? 0])),
    4,
    0.12,
  );
  const per = tanggalPendek(d.periode.batas);

  return (
    <>
      <Legenda
        className="mb-3"
        butir={[
          { label: `Menunggak per ${per}`, warna: WARNA.waspada },
          { label: 'Dilelang', warna: WARNA.jelek },
          ...SERI.filter((s) => d[s.rata] != null).map((s) => ({
            label: `Rata-rata ${persen(d[s.rata])}`,
            warna: s.warna,
            putus: true,
          })),
        ]}
      />
      <ResponsiveContainer width="100%" height={data.length * 40 + 28}>
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 0, right: 36, bottom: 0, left: 0 }}
          barGap={2}
          barCategoryGap="20%"
          {...klikBatang(data, sorot)}
        >
          <CartesianGrid horizontal={false} {...GRID} />
          {latarSorot(data, sorot, true)}
          <XAxis
            type="number"
            domain={[0, atas]}
            ticks={ticks}
            tickFormatter={sumbuPersen}
            {...SUMBU}
          />
          <YAxis
            type="category"
            dataKey="nama"
            width={104}
            interval={0}
            axisLine={false}
            tickLine={false}
            tick={<TickKecamatan data={data} />}
          />
          {tooltip(
            SERI.map((s) => ({ kunci: s.kunci, judul: s.judul, format: (v) => persen(v, 2) })),
            (b) => `${angka(b.anggota)} anggota, ${angka(b.transaksi)} transaksi`,
          )}
          {SERI.map(
            (s) =>
              d[s.rata] != null && (
                <ReferenceLine key={s.rata} x={d[s.rata]} stroke={s.warna} {...GARIS} />
              ),
          )}
          {SERI.map((s, i) => (
            <Bar
              key={s.kunci}
              dataKey={s.kunci}
              fill={s.warna}
              radius={UJUNG_KANAN}
              {...animasi(i === SERI.length - 1)}
            >
              {data.map((b) => (
                <Cell key={b.nama} fillOpacity={redup(sorot, b)} />
              ))}
              <LabelList
                dataKey="nama"
                content={({ x, y, width, height, value }) => {
                  const b = cari(data, value);
                  if (!b || b[s.kunci] == null) return null;
                  return (
                    <Angka
                      x={x + width + 5}
                      y={y + height / 2}
                      anchor="start"
                      baseline="central"
                      ukuran={10}
                      sorot={d[s.rata] != null && b[s.kunci] > d[s.rata]}
                    >
                      {persen(b[s.kunci])}
                    </Angka>
                  );
                }}
              />
            </Bar>
          ))}
        </BarChart>
      </ResponsiveContainer>
    </>
  );
});

export function KartuWilayah({ hasil, className }) {
  return (
    <KartuAnalitik
      judul="Tunggakan dan Lelang per Kecamatan"
      keterangan={keterangan.wilayah}
      rincian={{ bagian: 'wilayah' }}
      hasil={hasil}
      className={className}
    >
      {(d, sorot) => <Grafik d={d} sorot={sorot} />}
    </KartuAnalitik>
  );
}
