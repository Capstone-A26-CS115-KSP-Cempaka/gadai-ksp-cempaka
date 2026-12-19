import { memo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ReferenceLine,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import { KartuAnalitik, Legenda } from '../KartuAnalitik';
import { angka, persen } from '../format';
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
  UJUNG_ATAS,
  UJUNG_KANAN,
  useAnimasi,
} from './bersama.js';
import { WARNA } from './gaya';
import { keterangan, skalaLabel } from './notebook.js';

const OPSI = [
  ['jenis', 'Per jenis'],
  ['pinjaman', 'Per pinjaman'],
];
const SERI_TOOLTIP = [
  { kunci: 'dilelang_persen', judul: 'Dilelang', format: (v) => persen(v, 2) },
  { kunci: 'ditebus_persen', judul: 'Ditebus', format: (v) => persen(v, 2) },
];
const detail = (b) => `${angka(b.dilelang)} dari ${angka(b.selesai)} gadai selesai dilelang`;
const legendaRata = (rata) =>
  rata != null
    ? [{ label: `Rata-rata dilelang ${persen(rata)}`, warna: WARNA.muted, putus: true }]
    : [];

/**
 * Per jenis barang: batang 100% dilelang (merah) lalu ditebus (hijau). Angka di kanan = persen
 * dilelang (berjudul kolom "Dilelang"), tebal bila di atas rata-rata.
 */
const PerJenis = memo(function PerJenis({ d, sorot }) {
  const animasi = useAnimasi(d.per_jenis.length);
  const rata = d.persen_dilelang;
  const data = d.per_jenis.map((j) => ({
    nama: j.jenis_barang,
    dilelang_persen: j.persen_dilelang ?? 0,
    ditebus_persen: 100 - (j.persen_dilelang ?? 0),
    dilelang: j.dilelang,
    selesai: j.selesai,
    diAtas: rata != null && (j.persen_dilelang ?? 0) > rata,
  }));
  const pertama = data[0]?.nama;
  return (
    <>
      <Legenda
        className="mb-3"
        butir={[
          { label: 'Dilelang', warna: WARNA.jelek },
          { label: 'Ditebus', warna: WARNA.baik },
        ]}
      />
      <ResponsiveContainer width="100%" height={data.length * 24 + 44}>
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 16, right: 48, bottom: 0, left: 0 }}
          barCategoryGap="22%"
          {...klikBatang(data, sorot)}
        >
          {latarSorot(data, sorot, true)}
          <XAxis
            type="number"
            domain={[0, 100]}
            ticks={[0, 50, 100]}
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
          {tooltip(SERI_TOOLTIP, detail)}
          <Bar
            dataKey="dilelang_persen"
            stackId="jenis"
            fill={WARNA.jelek}
            stroke="#fff"
            strokeWidth={1}
            {...animasi(false)}
          >
            {data.map((b) => (
              <Cell key={b.nama} fillOpacity={redup(sorot, b)} />
            ))}
          </Bar>
          <Bar
            dataKey="ditebus_persen"
            stackId="jenis"
            fill={WARNA.baik}
            radius={UJUNG_KANAN}
            stroke="#fff"
            strokeWidth={1}
            {...animasi()}
          >
            {data.map((b) => (
              <Cell key={b.nama} fillOpacity={redup(sorot, b)} />
            ))}
            <LabelList
              dataKey="nama"
              content={({ x, y, width, height, value }) => {
                const b = cari(data, value);
                if (!b) return null;
                const kiri = x + width + 8;
                return (
                  <g>
                    {value === pertama && (
                      <text x={kiri} y={y - 8} fontSize={10} fill={WARNA.muted}>
                        Dilelang
                      </text>
                    )}
                    <Angka
                      x={kiri}
                      y={y + height / 2}
                      anchor="start"
                      baseline="central"
                      sorot={b.diAtas}
                    >
                      {persen(b.dilelang_persen)}
                    </Angka>
                  </g>
                );
              }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </>
  );
});

/** Persen dilelang per besar pinjaman; di atas rata-rata merah, sisanya netral. */
const PerPinjaman = memo(function PerPinjaman({ d, sorot }) {
  const animasi = useAnimasi(d.per_kelompok.length);
  const rata = d.persen_dilelang;
  const data = d.per_kelompok.map((k) => ({
    nama: k.kelompok,
    judulTooltip: `Pinjaman ${k.kelompok}`,
    dilelang_persen: k.persen_dilelang,
    dilelang: k.dilelang,
    selesai: k.selesai,
    diAtas: rata != null && (k.persen_dilelang ?? 0) > rata,
  }));
  const { atas, ticks } = skalaLabel(Math.max(...data.map((b) => b.dilelang_persen ?? 0)), 4, 0.12);
  return (
    <>
      <Legenda
        className="mb-3"
        butir={[{ label: 'Di atas rata-rata', warna: WARNA.jelek }, ...legendaRata(rata)]}
      />
      <ResponsiveContainer width="100%" height={data.length ? 220 : 0}>
        <BarChart
          data={data}
          margin={{ top: 16, right: 0, bottom: 0, left: 0 }}
          barCategoryGap="28%"
          {...klikBatang(data, sorot)}
        >
          <CartesianGrid vertical={false} {...GRID} />
          {latarSorot(data, sorot)}
          <XAxis dataKey="nama" interval={0} {...SUMBU} axisLine={{ stroke: WARNA.garis }} />
          <YAxis
            domain={[0, atas]}
            ticks={ticks}
            tickFormatter={sumbuPersen}
            width={36}
            {...SUMBU}
          />
          {tooltip([SERI_TOOLTIP[0]], detail)}
          {rata != null && <ReferenceLine y={rata} {...GARIS_RATA} />}
          <Bar dataKey="dilelang_persen" radius={UJUNG_ATAS} {...animasi()}>
            {data.map((b) => (
              <Cell
                key={b.nama}
                fill={b.diAtas ? WARNA.jelek : WARNA.netral}
                fillOpacity={redup(sorot, b)}
              />
            ))}
            <LabelList
              dataKey="nama"
              content={({ x, y, width, value }) => {
                const b = cari(data, value);
                if (!b || b.dilelang_persen == null) return null;
                return (
                  <Angka x={x + width / 2} y={y - 6} sorot={b.diAtas}>
                    {persen(b.dilelang_persen)}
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
 * BQ-05, isi grafik mengikuti notebook "Gadai Selesai: Ditebus vs Dilelang": per jenis barang
 * (batang 100%) atau persen dilelang per besar pinjaman (dengan garis rata-rata).
 */
export function KartuPenyelesaian({ hasil, className }) {
  const [tampilan, setTampilan] = useState('jenis');
  return (
    <KartuAnalitik
      judul="Gadai Selesai: Ditebus vs Dilelang"
      keterangan={keterangan.penyelesaian}
      pilihan={{ nilai: tampilan, opsi: OPSI, onUbah: setTampilan }}
      rincian={{ bagian: 'penyelesaian', tampilan, pilihanDiPopUp: true }}
      hasil={hasil}
      className={className}
    >
      {(d, sorot) =>
        !d.selesai ? (
          <p className="rounded-xl bg-muted px-4 py-8 text-center text-sm text-muted-foreground">
            Belum ada gadai yang selesai pada periode ini.
          </p>
        ) : tampilan === 'jenis' ? (
          <PerJenis d={d} sorot={sorot} />
        ) : (
          <PerPinjaman d={d} sorot={sorot} />
        )
      }
    </KartuAnalitik>
  );
}
