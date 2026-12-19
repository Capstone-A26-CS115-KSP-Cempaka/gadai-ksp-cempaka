import { memo } from 'react';
import {
  Bar,
  BarChart,
  Cell,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts';
import { KartuAnalitik, Legenda } from '../KartuAnalitik';
import { angka } from '../format';
import { Angka } from './dasar';
import {
  cari,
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
import { keterangan, skalaLabel } from './notebook.js';

const SERI = [
  { kunci: 'bayar_bunga', judul: 'Bayar bunga', warna: WARNA.gelap },
  { kunci: 'gadai_baru', judul: 'Gadai baru', warna: WARNA.baik },
  { kunci: 'tebus', judul: 'Tebus', warna: WARNA.lime },
];
const SERI_TOOLTIP = [
  ...SERI.map((s) => ({ ...s, format: (v) => `${angka(v, 2)}/hari` })),
  { kunci: 'total', judul: 'Total', format: (v) => `${angka(v, 2)}/hari` },
];
// Celah putih tipis antar-bagian batang bertumpuk.
const CELAH = { stroke: '#fff', strokeWidth: 1 };

const Grafik = memo(function Grafik({ d, sorot }) {
  const animasi = useAnimasi(d.per_hari.length);
  const [lebar, ukur] = useLebar();
  // Jatah per hari sempit: nama hari disingkat (Sen, Sel, ...).
  const singkat = lebar > 0 && lebar / Math.max(d.per_hari.length, 1) < 64;
  const adaSorot = d.tersibuk !== d.tersepi;
  const data = d.per_hari.map((h) => ({
    nama: h.hari,
    bayar_bunga: h.bayar_bunga,
    gadai_baru: h.gadai_baru,
    tebus: h.tebus,
    total: h.total,
    hari_buka: h.hari_buka,
    sorot: adaSorot && (h.hari === d.tersibuk || h.hari === d.tersepi),
  }));
  const { atas, ticks } = skalaLabel(Math.max(...data.map((b) => b.total ?? 0)), 4, 0.12);

  return (
    <>
      <Legenda className="mb-3" butir={SERI.map((s) => ({ label: s.judul, warna: s.warna }))} />
      <ResponsiveContainer width="100%" height={264} onResize={ukur}>
        <BarChart
          data={data}
          margin={{ top: 16, right: 0, bottom: 0, left: 0 }}
          barCategoryGap="28%"
          {...klikBatang(data, sorot)}
        >
          <CartesianGrid vertical={false} {...GRID} />
          {latarSorot(data, sorot)}
          <XAxis
            dataKey="nama"
            interval={0}
            {...SUMBU}
            axisLine={{ stroke: WARNA.garis }}
            tickFormatter={(v) => (singkat ? v.slice(0, 3) : v)}
          />
          <YAxis domain={[0, atas]} ticks={ticks} width={32} {...SUMBU} />
          {tooltip(SERI_TOOLTIP, (b) => `Rata-rata dari ${b.hari_buka} hari buka`)}
          {SERI.map((s, i) => {
            const terakhir = i === SERI.length - 1;
            return (
              <Bar
                key={s.kunci}
                dataKey={s.kunci}
                stackId="hari"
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
                      if (!b) return null;
                      return (
                        <Angka x={x + width / 2} y={y - 6} sorot={b.sorot}>
                          {angka(b.total, 1)}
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
 * BQ-02, isi grafik mengikuti notebook: batang bertumpuk bayar bunga, gadai baru, dan tebus per
 * hari loket buka. Angka hari tersibuk dan tersepi ditebalkan (nama harinya ada di keterangan).
 */
export function KartuTransaksiHarian({ hasil, className }) {
  return (
    <KartuAnalitik
      judul="Rata-rata Transaksi per Hari Loket Buka"
      keterangan={keterangan.transaksiHarian}
      rincian={{ bagian: 'transaksi-harian' }}
      hasil={hasil}
      className={className}
    >
      {(d, sorot) => <Grafik d={d} sorot={sorot} />}
    </KartuAnalitik>
  );
}
