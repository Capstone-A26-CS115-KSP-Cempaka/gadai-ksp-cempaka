import { memo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import { KartuAnalitik, Legenda } from '../KartuAnalitik';
import { angka, persen, rupiah } from '../format';
import { Angka, TickNama } from './dasar';
import {
  cari,
  GRID,
  SUMBU,
  tooltip,
  UJUNG_KANAN,
  useAnimasi,
  klikBatang,
  latarSorot,
  redup,
} from './bersama.js';
import { WARNA } from './gaya';
import { barisBarang } from './barang.js';
import { keterangan, skalaLabel } from './notebook.js';

const SERI_TOOLTIP = [
  { kunci: 'nilai', judul: 'Gadai aktif', format: (v) => angka(v) },
  { kunci: 'persen', judul: 'Porsi', format: (v) => persen(v, 2) },
  { kunci: 'pinjaman', judul: 'Total pinjaman', format: rupiah },
];

const Grafik = memo(function Grafik({ d, sorot }) {
  const animasi = useAnimasi(d.per_jenis.length);
  const data = barisBarang(d.per_jenis).map((b, i) => ({
    ...b,
    teratas: d.per_jenis[i].teratas,
  }));
  const { atas, ticks } = skalaLabel(Math.max(...data.map((b) => b.nilai ?? 0)), 4, 0.1);

  return (
    <>
      <Legenda
        className="mb-3"
        butir={[
          { label: 'Lima jenis teratas', warna: WARNA.gelap },
          { label: 'Jenis lainnya', warna: WARNA.netral },
        ]}
      />
      <ResponsiveContainer width="100%" height={data.length * 28 + 28}>
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 0, right: 36, bottom: 0, left: 0 }}
          barCategoryGap="22%"
          {...klikBatang(data, sorot)}
        >
          <CartesianGrid horizontal={false} {...GRID} />
          {latarSorot(data, sorot, true)}
          <XAxis type="number" domain={[0, atas]} ticks={ticks} {...SUMBU} />
          <YAxis
            type="category"
            dataKey="nama"
            width={112}
            interval={0}
            axisLine={false}
            tickLine={false}
            tick={<TickNama />}
          />
          {tooltip(SERI_TOOLTIP)}
          <Bar dataKey="nilai" radius={UJUNG_KANAN} {...animasi()}>
            {data.map((b) => (
              <Cell
                key={b.nama}
                fill={b.teratas ? WARNA.gelap : WARNA.netral}
                fillOpacity={redup(sorot, b)}
              />
            ))}
            <LabelList
              dataKey="nama"
              content={({ x, y, width, height, value }) => {
                const b = cari(data, value);
                if (!b) return null;
                return (
                  <Angka
                    x={x + width + 6}
                    y={y + height / 2}
                    anchor="start"
                    baseline="central"
                    sorot={b.teratas}
                  >
                    {angka(b.nilai)}
                  </Angka>
                );
              }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </>
  );
});

/**
 * BQ-04, isi grafik mengikuti notebook: jumlah barang yang tersimpan (gadai aktif) per akhir
 * periode per jenis, lima teratas hijau gelap. Porsi dan total pinjaman per jenis ada di tooltip.
 */
export function KartuJenisBarang({ hasil, className }) {
  return (
    <KartuAnalitik
      judul="Barang yang Tersimpan"
      keterangan={keterangan.jenisBarang}
      rincian={{ bagian: 'jenis-barang' }}
      hasil={hasil}
      className={className}
    >
      {(d, sorot) => <Grafik d={d} sorot={sorot} />}
    </KartuAnalitik>
  );
}
