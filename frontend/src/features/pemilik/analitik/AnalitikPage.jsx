import { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BarisKpi } from './BarisKpi';
import { bulanPendek, tanggalPendek } from './format';
import { KartuBinning } from './grafik/KartuBinning';
import { KartuJenisBarang } from './grafik/KartuJenisBarang';
import { KartuLamaTunggakan } from './grafik/KartuLamaTunggakan';
import { KartuPendapatanBunga } from './grafik/KartuPendapatanBunga';
import { KartuPenyelesaian } from './grafik/KartuPenyelesaian';
import { KartuRfm } from './grafik/KartuRfm';
import { KartuTransaksiHarian } from './grafik/KartuTransaksiHarian';
import { KartuTunggakan } from './grafik/KartuTunggakan';
import { KartuWilayah } from './grafik/KartuWilayah';
import { useAnalitik } from './useAnalitik';

/**
 * Halaman Analitik Usaha untuk Pemilik. Tab Ringkasan berisi grafik BQ-01 sampai BQ-05,
 * tab Segmen & wilayah berisi kelompok pinjaman, segmen anggota, dan kecamatan.
 * Modul: pemilik/analitik · Penanggung jawab: Dennis
 */

// Label DATA CONTOH tampil karena datanya masih dari seeder, belum data asli koperasi.
const DATA_CONTOH = true;

// TODO(konfirmasi tim): periode masih bawaan API sampai filter periode dari Patrich selesai.
const PERIODE = {};

const TAB = [
  ['ringkasan', 'Ringkasan'],
  ['segmen', 'Segmen & wilayah'],
];

export function AnalitikPage() {
  const [tab, setTab] = useState('ringkasan');
  const tunggakan = useAnalitik('tunggakan', PERIODE);
  const harian = useAnalitik('transaksi-harian', PERIODE);
  const pendapatan = useAnalitik('pendapatan-bunga', PERIODE);
  const jenisBarang = useAnalitik('jenis-barang', PERIODE);
  const penyelesaian = useAnalitik('penyelesaian', PERIODE);
  const rfm = useAnalitik('rfm', PERIODE);
  const binning = useAnalitik('binning', PERIODE);
  const wilayah = useAnalitik('wilayah', PERIODE);

  // Label periode cukup diambil dari satu grafik karena semua grafik berakhir di bulan yang sama.
  const p = (tab === 'ringkasan' ? tunggakan : binning).data?.periode;
  const labelPeriode =
    p &&
    (tab === 'ringkasan'
      ? `s.d. ${bulanPendek(p.sampai)} ${p.sampai.slice(0, 4)}`
      : `per ${tanggalPendek(p.batas)}`);

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold">Analitik Usaha</h1>
        <p className="text-sm text-muted-foreground">Grafik dan tren usaha</p>
      </header>

      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" className="flex gap-0.5 rounded-xl bg-[#E6EAE8] p-1">
          {TAB.map(([kunci, label]) => (
            <button
              key={kunci}
              role="tab"
              aria-selected={tab === kunci}
              onClick={() => setTab(kunci)}
              className={cn(
                'min-h-11 rounded-lg px-4 text-sm sm:min-h-9',
                tab === kunci ? 'bg-white font-semibold' : 'font-medium text-muted-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {DATA_CONTOH && (
            <span className="rounded-lg bg-[#EAECEB] px-3 py-1.5 text-xs text-muted-foreground">
              DATA CONTOH
            </span>
          )}
          {labelPeriode && (
            <span className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm font-semibold">
              <CalendarDays className="size-4 text-muted-foreground" aria-hidden /> {labelPeriode}
            </span>
          )}
        </div>
      </div>

      {tab === 'ringkasan' ? (
        <>
          <BarisKpi
            tunggakan={tunggakan}
            jenisBarang={jenisBarang}
            pendapatan={pendapatan}
            penyelesaian={penyelesaian}
          />
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            <KartuTunggakan hasil={tunggakan} />
            <KartuTransaksiHarian hasil={harian} />
            <KartuPendapatanBunga hasil={pendapatan} className="md:col-span-2 lg:col-span-1" />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <KartuJenisBarang hasil={jenisBarang} />
            <KartuPenyelesaian hasil={penyelesaian} />
          </div>
        </>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-[7fr_5fr]">
            <KartuBinning hasil={binning} />
            <KartuLamaTunggakan hasil={binning} />
          </div>
          <div className="grid gap-4 lg:grid-cols-[5fr_7fr]">
            <KartuRfm hasil={rfm} />
            <KartuWilayah hasil={wilayah} />
          </div>
        </>
      )}
    </div>
  );
}
