import { useEffect, useRef, useState } from 'react';
import { ChevronDown, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Pilihan } from './KartuAnalitik';
import { KotakPeriode } from './KotakPeriode';
import { PILIHAN_RENTANG, keteranganPeriode, labelPeriode } from './pilihanPeriode.js';

const OPSI_RENTANG = PILIHAN_RENTANG.map((n) => [n, `${n} bln`]);

/**
 * Pilihan periode halaman Analitik (lihat pilihanPeriode.js): tombol yang membuka kotak pilih
 * bulan, dan pintasan 3/6/12 bln terakhir sampai saat ini.
 * Hanya untuk tab Ringkasan (tab Segmen & wilayah selalu per hari ini, tanpa pilihan periode).
 * @param {{ info: object|null, infoGagal?: boolean, onCobaLagiInfo?: () => void,
 *   periode: ReturnType<import('./usePeriode').usePeriode> }} props
 *   infoGagal: daftar periode gagal dimuat → tombol coba lagi di samping pilihan.
 *   penuh: tombol selebar wadahnya tanpa pintasan bulan (panel What-if).
 */
export function PilihPeriode({ info, infoGagal, onCobaLagiInfo, periode, penuh }) {
  const { dari, bulan, rentang, bulanBerjalan, ubah } = periode;
  const [buka, setBuka] = useState(false);
  const wadahRef = useRef(null);
  const pemicuRef = useRef(null);

  const tutup = (kembalikanFokus = true) => {
    setBuka(false);
    if (kembalikanFokus) pemicuRef.current?.focus();
  };

  useEffect(() => {
    if (!buka) return undefined;
    const klikLuar = (e) => !wadahRef.current?.contains(e.target) && setBuka(false);
    const tombol = (e) => {
      if (e.key !== 'Escape') return;
      setBuka(false);
      pemicuRef.current?.focus();
    };
    document.addEventListener('pointerdown', klikLuar);
    document.addEventListener('keydown', tombol);
    return () => {
      document.removeEventListener('pointerdown', klikLuar);
      document.removeEventListener('keydown', tombol);
    };
  }, [buka]);

  const terapkan = (awal, akhir) => {
    ubah({ dari: awal, sampai: akhir });
    tutup();
  };

  return (
    <div ref={wadahRef} className="relative flex flex-wrap items-center gap-2">
      <button
        ref={pemicuRef}
        type="button"
        disabled={!info}
        onClick={() => setBuka((b) => !b)}
        aria-haspopup="dialog"
        aria-expanded={buka}
        aria-label={`Periode: ${labelPeriode(periode)}`}
        title={keteranganPeriode(periode) ?? undefined}
        className={cn(
          'inline-flex min-h-11 min-w-36 items-center justify-between gap-2 rounded-md border border-border bg-white pr-3 pl-3 text-sm font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60 sm:min-h-[38px]',
          penuh && 'w-full',
        )}
      >
        {labelPeriode(periode)}
        <ChevronDown
          className={cn('size-4 text-muted-foreground transition-transform', buka && 'rotate-180')}
          aria-hidden
        />
      </button>
      {buka && info && (
        <KotakPeriode
          dari={dari}
          sampai={bulan}
          bulanBerjalan={bulanBerjalan}
          bulanPertama={info.bulan_pertama}
          onTerapkan={terapkan}
          onTutup={() => tutup()}
        />
      )}
      {infoGagal && (
        <button
          type="button"
          onClick={onCobaLagiInfo}
          className="inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-xs font-medium text-destructive hover:bg-muted sm:min-h-9"
        >
          <RefreshCw className="size-3.5" aria-hidden /> Daftar periode gagal dimuat, coba lagi
        </button>
      )}
      {!penuh && (
        <Pilihan
          nilai={rentang}
          opsi={OPSI_RENTANG}
          onUbah={(n) => {
            tutup(false);
            ubah({ rentang: n });
          }}
          label="Rentang bulan terakhir"
          className="sm:min-h-[38px] sm:p-1"
        />
      )}
    </div>
  );
}
