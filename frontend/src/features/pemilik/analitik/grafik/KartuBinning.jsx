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
import { angka, persen, rupiah } from '../format';
import { Angka } from './dasar';
import {
  cari,
  GRID,
  SUMBU,
  sumbuPersen,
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
  { kunci: 'transaksi', judul: 'Porsi transaksi', warna: WARNA.netral },
  { kunci: 'pinjaman', judul: 'Porsi total pinjaman', warna: WARNA.gelap },
];

/** Persen transaksi dan persen total pinjaman per kelompok besar pinjaman. */
const Grafik = memo(function Grafik({ d, sorot }) {
  const animasi = useAnimasi(d.kelompok.length);
  const [lebar, ukur] = useLebar();
  // Jatah per kelompok sempit: angka hanya di batang pinjaman (yang jadi pokok cerita).
  const rapat = lebar > 0 && lebar / Math.max(d.kelompok.length, 1) < 96;
  const data = d.kelompok.map((k) => ({
    nama: k.kelompok,
    judulTooltip: `Pinjaman ${k.kelompok}`,
    transaksi: k.persen_transaksi,
    pinjaman: k.persen_pinjaman,
    jumlah: k.transaksi,
    rupiah: k.pinjaman,
  }));
  const { atas, ticks } = skalaLabel(
    Math.max(...data.flatMap((b) => [b.transaksi ?? 0, b.pinjaman ?? 0])),
    4,
    0.1,
  );
  return (
    <>
      <Legenda className="mb-3" butir={SERI.map((s) => ({ label: s.judul, warna: s.warna }))} />
      <ResponsiveContainer width="100%" height={220} onResize={ukur}>
        <BarChart
          data={data}
          margin={{ top: 16, right: 0, bottom: 0, left: 0 }}
          barGap={2}
          barCategoryGap="24%"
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
          {tooltip(
            SERI.map((s) => ({ kunci: s.kunci, judul: s.judul, format: (v) => persen(v, 2) })),
            (b) => `${angka(b.jumlah)} transaksi, ${rupiah(b.rupiah)}`,
          )}
          {SERI.map((s, i) => {
            const pinjaman = s.kunci === 'pinjaman';
            return (
              <Bar
                key={s.kunci}
                dataKey={s.kunci}
                fill={s.warna}
                radius={UJUNG_ATAS}
                {...animasi(i === SERI.length - 1)}
              >
                {data.map((b) => (
                  <Cell key={b.nama} fillOpacity={redup(sorot, b)} />
                ))}
                {(pinjaman || !rapat) && (
                  <LabelList
                    dataKey="nama"
                    content={({ x, y, width, value }) => {
                      const b = cari(data, value);
                      // Angka abu disembunyikan bila batangnya lebih sempit dari angkanya.
                      if (!b || b[s.kunci] == null || (!pinjaman && width < 34)) return null;
                      return (
                        <Angka x={x + width / 2} y={y - 6} sorot={pinjaman}>
                          {persen(b[s.kunci])}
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
 * Kelompok besar pinjaman, isi grafik mengikuti panel kiri gambar notebook "Kelompok Pinjaman
 * dan Lama Tunggakan". Data dari API binning (profil semua gadai sampai hari ini).
 */
export function KartuBinning({ hasil, className }) {
  return (
    <KartuAnalitik
      judul="Kelompok Pinjaman"
      keterangan={keterangan.binning}
      rincian={{ bagian: 'binning' }}
      hasil={hasil}
      className={className}
    >
      {(d, sorot) => <Grafik d={d} sorot={sorot} />}
    </KartuAnalitik>
  );
}
