import { useEffect } from 'react';
import { RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { PilihPeriode } from './PilihPeriode';
import { TabRingkasan } from './TabRingkasan';
import { TabSegmen } from './TabSegmen';
import { namaBulan, tanggalPendek } from './format';
import { kosongkanSimpanan, useInfoAnalitik } from './useAnalitik';
import { hariIniWib, paramsSegmen, perluSegarkan } from './pilihanPeriode.js';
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

  const hariIni = tanggalPendek(hariIniWib());
  const sejak = info?.bulan_pertama ? ` · semua gadai sejak ${namaBulan(info.bulan_pertama)}` : '';

  // Data yang disimpan selama halaman terbuka dibuang saat halaman ditutup.
  useEffect(() => kosongkanSimpanan, []);

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-2xl font-bold">Analitik Usaha</h1>
        <p className="text-sm text-muted-foreground">Grafik dan tren usaha · data dari tim DS</p>
      </header>

      <div className="flex flex-wrap items-start gap-3">
        <div role="tablist" className="flex gap-1 rounded-xl bg-[#E9EDEB] p-1">
          {TAB.map(([kunci, label]) => (
            <button
              key={kunci}
              role="tab"
              aria-selected={tab === kunci}
              onClick={() => ubah({ tab: kunci })}
              className={cn(
                'min-h-11 rounded-lg px-4 text-sm sm:min-h-9',
                tab === kunci
                  ? 'bg-secondary font-semibold text-white'
                  : 'font-medium text-muted-foreground',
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
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl bg-white px-3 py-2 text-sm">
          <span className="flex min-w-0 items-center gap-2">
            <span className="size-2 shrink-0 rounded-full bg-success" aria-hidden />
            {tab === 'segmen'
              ? `Kondisi per ${hariIni}${sejak}`
              : `Data sampai ${hariIni} · diperbarui otomatis tiap 60 detik`}
          </span>
          {tab === 'ringkasan' && (
            <button
              type="button"
              onClick={segarkan}
              className="ml-auto inline-flex min-h-11 items-center gap-1 rounded-md px-1 text-xs font-semibold text-[#0B5D2A] hover:underline sm:min-h-0"
            >
              <RefreshCw className="size-3.5" aria-hidden /> Muat ulang
            </button>
          )}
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
