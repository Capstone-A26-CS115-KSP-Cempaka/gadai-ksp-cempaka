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
import { angka, tanggalPendek } from '../format';
import { Angka } from './dasar';
import {
  cari,
  GRID,
  SUMBU,
  tooltip,
  UJUNG_ATAS,
  useAnimasi,
  klikBatang,
  latarSorot,
  redup,
} from './bersama.js';
import { WARNA } from './gaya';
import { skalaLabel } from './notebook.js';

// Seperti notebook: 1–30 hari amber, lebih dari 30 hari merah.
const WARNA_TELAT = [WARNA.waspada, WARNA.jelek, WARNA.jelek];

/** Jumlah gadai menunggak menurut lama telat. */
const Grafik = memo(function Grafik({ d, sorot }) {
  const animasi = useAnimasi(d.lama_telat.length);
  const data = d.lama_telat.map((k, i) => ({ nama: k.kelompok, nilai: k.gadai, i }));
  const { atas, ticks } = skalaLabel(Math.max(...data.map((b) => b.nilai ?? 0), 1), 4, 0.1);
  return (
    <>
      <Legenda
        className="mb-3"
        butir={[
          { label: 'Telat ≤ 30 hari', warna: WARNA.waspada },
          { label: 'Telat > 30 hari', warna: WARNA.jelek },
        ]}
      />
      <ResponsiveContainer width="100%" height={220}>
        <BarChart
          data={data}
          margin={{ top: 16, right: 0, bottom: 0, left: 0 }}
          barCategoryGap="30%"
          {...klikBatang(data, sorot)}
        >
          <CartesianGrid vertical={false} {...GRID} />
          {latarSorot(data, sorot)}
          <XAxis dataKey="nama" interval={0} {...SUMBU} axisLine={{ stroke: WARNA.garis }} />
          <YAxis domain={[0, atas]} ticks={ticks} allowDecimals={false} width={32} {...SUMBU} />
          {tooltip([{ kunci: 'nilai', judul: 'Gadai menunggak', format: (v) => angka(v) }])}
          <Bar dataKey="nilai" radius={UJUNG_ATAS} {...animasi()}>
            {data.map((b) => (
              <Cell
                key={b.nama}
                fill={WARNA_TELAT[b.i] ?? WARNA.jelek}
                fillOpacity={redup(sorot, b)}
              />
            ))}
            <LabelList
              dataKey="nama"
              content={({ x, y, width, value }) => {
                const b = cari(data, value);
                if (!b) return null;
                return (
                  <Angka x={x + width / 2} y={y - 6} sorot>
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
 * Lama keterlambatan gadai yang menunggak, isi grafik mengikuti panel kanan gambar notebook
 * "Kelompok Pinjaman dan Lama Tunggakan". Datanya mengikuti API binning.
 */
export function KartuLamaTunggakan({ hasil, className }) {
  return (
    <KartuAnalitik
      judul="Lama Tunggakan"
      keterangan={(d) =>
        `${angka(d.total_menunggak)} gadai menunggak per ${tanggalPendek(d.periode.batas)}`
      }
      rincian={{ bagian: 'lama-tunggakan' }}
      hasil={hasil}
      className={className}
    >
      {(d, sorot) => <Grafik d={d} sorot={sorot} />}
    </KartuAnalitik>
  );
}
