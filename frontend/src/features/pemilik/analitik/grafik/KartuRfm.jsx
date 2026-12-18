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
import { Button } from '@/components/ui/button';
import { KartuAnalitik, Legenda } from '../KartuAnalitik';
import { angka, persen } from '../format';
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
  { kunci: 'anggota', judul: 'Porsi anggota', warna: WARNA.netral },
  { kunci: 'pinjaman', judul: 'Porsi total pinjaman', warna: WARNA.gelap },
];
const pasifTinggi = (d) => d.segmen.find((s) => s.segmen === 'Pasif Bernilai Tinggi')?.anggota ?? 0;

/**
 * Nama segmen (dua baris: "Aktif" / "Bernilai Tinggi"; tiga baris bila sempit) dan jumlah
 * anggotanya. Rata-rata hari sejak gadai terakhir ada di tooltip.
 */
function TickSegmen({ x, y, payload, data, sempit }) {
  const b = cari(data, payload.value);
  const [status, ...nilai] = payload.value.split(' ');
  const nama = sempit ? [status, ...nilai] : [status, nilai.join(' ')];
  return (
    <text x={x} y={y} textAnchor="middle" fontSize={11}>
      {nama.map((teks, i) => (
        <tspan key={teks} x={x} dy={i === 0 ? '0.9em' : '1.2em'} fill={WARNA.ink}>
          {teks}
        </tspan>
      ))}
      {b && (
        <tspan x={x} dy="1.3em" fill={WARNA.muted}>
          {angka(b.jumlah)} anggota
        </tspan>
      )}
    </text>
  );
}

const Grafik = memo(function Grafik({ d, sorot }) {
  const animasi = useAnimasi(d.segmen.length);
  const [lebar, ukur] = useLebar();
  const jatah = lebar > 0 ? lebar / Math.max(d.segmen.length, 1) : 200;
  const sempit = jatah < 84;
  // Jatah sempit: angka hanya di batang pinjaman (yang jadi pokok cerita).
  const rapat = jatah < 96;
  const data = d.segmen.map((s) => ({
    nama: s.segmen,
    anggota: s.persen_anggota,
    pinjaman: s.persen_pinjaman,
    jumlah: s.anggota,
    recency: s.rata_recency,
  }));
  const { atas, ticks } = skalaLabel(
    Math.max(...data.flatMap((b) => [b.anggota ?? 0, b.pinjaman ?? 0])),
    4,
    0.1,
  );
  return (
    <>
      <Legenda className="mb-3" butir={SERI.map((s) => ({ label: s.judul, warna: s.warna }))} />
      <ResponsiveContainer width="100%" height={sempit ? 284 : 280} onResize={ukur}>
        <BarChart
          data={data}
          margin={{ top: 16, right: 0, bottom: 0, left: 0 }}
          barGap={2}
          barCategoryGap="22%"
          {...klikBatang(data, sorot)}
        >
          <CartesianGrid vertical={false} {...GRID} />
          {latarSorot(data, sorot)}
          <XAxis
            dataKey="nama"
            interval={0}
            height={sempit ? 62 : 48}
            axisLine={{ stroke: WARNA.garis }}
            tickLine={false}
            tick={<TickSegmen data={data} sempit={sempit} />}
          />
          <YAxis
            domain={[0, atas]}
            ticks={ticks}
            tickFormatter={sumbuPersen}
            width={36}
            {...SUMBU}
          />
          {tooltip(
            SERI.map((s) => ({ kunci: s.kunci, judul: s.judul, format: (v) => persen(v, 2) })),
            (b) =>
              !b.jumlah
                ? 'Belum ada anggota'
                : `${angka(b.jumlah)} anggota` +
                  (b.recency != null ? `, gadai terakhir ±${angka(b.recency)} hari lalu` : ''),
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
 * Segmen anggota RFM, isi grafik mengikuti notebook: porsi anggota (netral) dan porsi total
 * pinjaman (hijau gelap) per segmen. Tombol "Lihat daftar" membuka daftar anggota (bawaan segmen
 * Pasif Bernilai Tinggi, jadi jumlah di tombol = segmen itu).
 */
export function KartuRfm({ hasil, onLihatDaftar, className }) {
  return (
    <KartuAnalitik
      judul="Segmen Anggota RFM"
      keterangan={keterangan.rfm}
      rincian={{ bagian: 'rfm' }}
      aksi={(d) =>
        d.anggota > 0 &&
        onLihatDaftar && (
          <Button
            variant="secondary"
            className="min-h-11 rounded-full px-3 text-xs sm:min-h-8"
            onClick={onLihatDaftar}
          >
            Lihat daftar ({angka(pasifTinggi(d))})
          </Button>
        )
      }
      hasil={hasil}
      className={className}
    >
      {(d, sorot) => <Grafik d={d} sorot={sorot} />}
    </KartuAnalitik>
  );
}
