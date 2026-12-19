import { memo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  LabelList,
  Line,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import { KartuAnalitik, Legenda } from '../KartuAnalitik';
import { angka, bulanPendek, namaBulan, persen } from '../format';
import { Angka, TickNama } from './dasar';
import {
  cari,
  GARIS_RATA,
  GRID,
  klikBatang,
  latarSorot,
  redup,
  SUMBU,
  sumbuPersen,
  tooltip,
  UJUNG_KANAN,
  useAnimasi,
  useLebar,
} from './bersama.js';
import { WARNA } from './gaya';
import { bulanPuncak, keterangan, skalaLabel, teksPuncak, warnaTunggakan } from './notebook.js';
import { detailTunggakan } from './tooltip.js';

const WARNA_JENIS = { merah: WARNA.jelek, hijau: WARNA.baik, netral: WARNA.netral };
const SERI_TOOLTIP = [{ kunci: 'nilai', judul: 'Menunggak', format: (v) => persen(v, 2) }];

const OPSI = [
  ['jenis', 'Per jenis'],
  ['bulan', 'Per bulan'],
];

/** Legenda garis rata-rata, dipakai kedua tampilan. */
const legendaRata = (rata) =>
  rata != null ? [{ label: `Rata-rata ${persen(rata)}`, warna: WARNA.muted, putus: true }] : [];

/** Garis persen menunggak per akhir bulan; bulan puncak berlatar merah tipis. */
const PerBulan = memo(function PerBulan({ d, sorot }) {
  const animasi = useAnimasi(d.per_bulan.length);
  const [lebar, ukur] = useLebar();
  // Sempit (mis. 12 bulan di kartu kecil): angka hanya di bulan puncak dan bulan terakhir.
  const rapat = lebar > 0 && lebar / Math.max(d.per_bulan.length, 1) < 44;
  const puncak = bulanPuncak(d.per_bulan);
  const akhir = d.per_bulan.length - 1;
  const data = d.per_bulan.map((b, i) => {
    const belum = d.periode.sementara && i === akhir;
    return {
      kunci: b.bulan,
      nama: bulanPendek(b.bulan) + (belum ? '*' : ''),
      judulTooltip: namaBulan(b.bulan) + (belum ? ' (belum lengkap)' : ''),
      nilai: b.persen,
      menunggak: b.menunggak,
      gadai_aktif: b.gadai_aktif,
      puncak: puncak.includes(b.bulan),
      akhir: i === akhir,
    };
  });
  const { atas, ticks } = skalaLabel(Math.max(...data.map((b) => b.nilai ?? 0)), 4, 0.25);
  const namaPuncak = data.filter((b) => b.puncak).map((b) => b.nama);

  return (
    <>
      <Legenda
        className="mb-3"
        butir={[
          ...(namaPuncak.length
            ? [{ label: teksPuncak(puncak), warna: 'rgb(220 38 38 / 0.15)' }]
            : []),
          ...legendaRata(d.rata_rata_persen),
        ]}
      />
      <ResponsiveContainer width="100%" height={220} onResize={ukur}>
        <ComposedChart
          data={data}
          margin={{ top: 16, right: 12, bottom: 0, left: 0 }}
          {...klikBatang(data, sorot)}
        >
          <CartesianGrid vertical={false} {...GRID} />
          <XAxis
            dataKey="nama"
            scale="band"
            interval={0}
            {...SUMBU}
            axisLine={{ stroke: WARNA.garis }}
          />
          <YAxis
            domain={[0, atas]}
            ticks={ticks}
            tickFormatter={sumbuPersen}
            width={36}
            {...SUMBU}
          />
          {namaPuncak.length > 0 && (
            <ReferenceArea
              x1={namaPuncak[0]}
              x2={namaPuncak[namaPuncak.length - 1]}
              fill={WARNA.jelek}
              fillOpacity={0.07}
              stroke="none"
            />
          )}
          {latarSorot(data, sorot)}
          {d.rata_rata_persen != null && <ReferenceLine y={d.rata_rata_persen} {...GARIS_RATA} />}
          {tooltip(SERI_TOOLTIP, (b) =>
            b.gadai_aktif != null
              ? `${angka(b.menunggak)} dari ${angka(b.gadai_aktif)} gadai aktif`
              : '',
          )}
          <Line
            dataKey="nilai"
            stroke={WARNA.gelap}
            strokeWidth={2}
            dot={{ r: 4, fill: '#fff', stroke: WARNA.gelap, strokeWidth: 2 }}
            activeDot={{ r: 5, fill: '#fff', stroke: WARNA.gelap, strokeWidth: 2 }}
            {...animasi()}
          >
            <LabelList
              dataKey="nama"
              content={({ x, y, value }) => {
                const b = cari(data, value);
                if (!b || b.nilai == null || (rapat && !b.puncak && !b.akhir)) return null;
                return (
                  <Angka x={x} y={y - 10} sorot={b.puncak}>
                    {persen(b.nilai)}
                  </Angka>
                );
              }}
            />
          </Line>
        </ComposedChart>
      </ResponsiveContainer>
    </>
  );
});

/** Persen menunggak per jenis barang dengan garis rata-rata. */
const PerJenis = memo(function PerJenis({ d, sorot }) {
  const animasi = useAnimasi(d.per_jenis.length);
  const rata = d.rata_rata_persen;
  const data = d.per_jenis.map((j, i) => ({
    nama: j.jenis_barang,
    nilai: j.persen,
    menunggak: j.menunggak,
    gadai_aktif: j.gadai_aktif,
    warna: warnaTunggakan(i, j.persen, d.per_jenis.length, rata),
  }));
  const { atas, ticks } = skalaLabel(Math.max(...data.map((b) => b.nilai ?? 0)), 3, 0.12);

  return (
    <>
      <Legenda
        className="mb-3"
        butir={[
          ...(data.some((b) => b.warna === 'merah')
            ? [{ label: 'Tertinggi', warna: WARNA.jelek }]
            : []),
          ...(data.some((b) => b.warna === 'hijau')
            ? [{ label: 'Terendah', warna: WARNA.baik }]
            : []),
          ...legendaRata(rata),
        ]}
      />
      <ResponsiveContainer width="100%" height={data.length * 24 + 28}>
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 0, right: 40, bottom: 0, left: 0 }}
          barCategoryGap="22%"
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
            width={112}
            interval={0}
            axisLine={false}
            tickLine={false}
            tick={<TickNama />}
          />
          {tooltip(SERI_TOOLTIP, (b) => detailTunggakan(b, d.per_bulan.length))}
          {rata != null && <ReferenceLine x={rata} {...GARIS_RATA} />}
          <Bar dataKey="nilai" radius={UJUNG_KANAN} {...animasi()}>
            {data.map((b) => (
              <Cell key={b.nama} fill={WARNA_JENIS[b.warna]} fillOpacity={redup(sorot, b)} />
            ))}
            <LabelList
              dataKey="nama"
              content={({ x, y, width, height, value }) => {
                const b = cari(data, value);
                if (!b || b.nilai == null) return null;
                return (
                  <Angka
                    x={x + width + 6}
                    y={y + height / 2}
                    anchor="start"
                    baseline="central"
                    sorot={b.warna !== 'netral'}
                  >
                    {persen(b.nilai)}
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
 * BQ-01, isi grafik mengikuti notebook: per jenis barang (tiga teratas merah bila di atas
 * rata-rata, terendah hijau) atau per akhir bulan (garis, bulan puncak berlatar merah tipis).
 */
export function KartuTunggakan({ hasil, className }) {
  const [tampilan, setTampilan] = useState('jenis');
  return (
    <KartuAnalitik
      judul="Tunggakan Gadai Aktif"
      keterangan={keterangan.tunggakan}
      pilihan={{ nilai: tampilan, opsi: OPSI, onUbah: setTampilan }}
      rincian={{ bagian: 'tunggakan', tampilan, pilihanDiPopUp: true }}
      hasil={hasil}
      className={className}
    >
      {(d, sorot) =>
        tampilan === 'jenis' ? <PerJenis d={d} sorot={sorot} /> : <PerBulan d={d} sorot={sorot} />
      }
    </KartuAnalitik>
  );
}
