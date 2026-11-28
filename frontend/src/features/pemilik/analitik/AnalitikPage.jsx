import { useEffect } from 'react';
import { Radio, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { PilihPeriode } from './PilihPeriode';
import { TabRingkasan } from './TabRingkasan';
import { TabSegmen } from './TabSegmen';
import { kosongkanSimpanan, useInfoAnalitik } from './useAnalitik';
import { paramsSegmen, perluSegarkan } from './pilihanPeriode.js';
import { usePeriode } from './usePeriode';
import { useSegarkan } from './useSegarkan';

/**
 * Halaman Analitik Usaha untuk Pemilik. Tab Ringkasan berisi grafik BQ-01 sampai BQ-05,
 * tab Segmen & wilayah berisi kelompok pinjaman, segmen anggota, dan kecamatan.
 * Ringkasan: mengikuti pilihan periode (bawaan 6 bln terakhir s.d. saat ini).
 * Segmen & wilayah: selalu profil per hari ini, tanpa pilihan periode.
 * Data yang memuat saat ini diperbarui otomatis tiap 60 detik.
 * Periode dan tab disimpan di alamat halaman (usePeriode). Hanya tab yang dibuka yang memuat data.
 * Modul: pemilik/analitik · Penanggung jawab: Dennis (tampilan), Patrich (data & saran)
 */

const TAB = [
  ['ringkasan', 'Ringkasan'],
  ['segmen', 'Segmen & wilayah'],
];

export function AnalitikPage() {
  const infoHasil = useInfoAnalitik();
  const info = infoHasil.data;
  const periode = usePeriode(info);
  const { tab, mode, api, bulanBerjalan, ubah } = periode;
  const segarkanAktif = perluSegarkan(periode);
  const { versi, segarkan } = useSegarkan(segarkanAktif);

  // Data yang disimpan selama halaman terbuka dibuang saat halaman ditutup.
  useEffect(() => kosongkanSimpanan, []);

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold">Analitik Usaha</h1>
        <p className="text-sm text-muted-foreground">Grafik dan tren usaha</p>
      </header>

      <div className="flex flex-wrap items-start gap-3">
        <div role="tablist" className="flex gap-0.5 rounded-xl bg-[#E6EAE8] p-1">
          {TAB.map(([kunci, label]) => (
            <button
              key={kunci}
              role="tab"
              aria-selected={tab === kunci}
              onClick={() => ubah({ tab: kunci })}
              className={cn(
                'min-h-11 rounded-lg px-4 text-sm sm:min-h-9',
                tab === kunci ? 'bg-white font-semibold' : 'font-medium text-muted-foreground',
              )}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === 'ringkasan' && (
          <div className="sm:ml-auto">
            <PilihPeriode
              info={info}
              infoGagal={Boolean(infoHasil.galat)}
              onCobaLagiInfo={infoHasil.muatUlang}
              periode={periode}
            />
          </div>
        )}
      </div>

      {segarkanAktif && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-white px-3 py-1.5 text-sm">
          <Radio className="size-4 shrink-0 text-success" aria-hidden />
          <span>Data sampai saat ini · diperbarui otomatis tiap 60 detik</span>
          <Button variant="ghost" className="ml-auto min-h-9 px-3 text-xs" onClick={segarkan}>
            <RefreshCw className="size-4" aria-hidden /> Muat ulang
          </Button>
        </div>
      )}

      {tab === 'ringkasan' ? (
        <TabRingkasan mode={mode} api={api} versi={versi} />
      ) : (
        <TabSegmen
          api={{ snapshot: paramsSegmen(bulanBerjalan) }}
          versi={versi}
          bulanPertama={info?.bulan_pertama}
        />
      )}
    </div>
  );
}
