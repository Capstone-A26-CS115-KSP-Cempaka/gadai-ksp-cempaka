import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { bulanPendek, namaBulan } from './format';
import { bulanTerkunci, daftarTahun, jumlahBulan, klikBulan } from './pilihanPeriode.js';

const BULAN = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, '0'));
const NAMA_BULAN = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];
const FOKUS = 'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';

/** ('2026-05', '2026-10') -> "Mei – Oktober 2026" */
function rentangPanjang(dari, sampai) {
  const nama = (k) => NAMA_BULAN[Number(k.slice(5, 7)) - 1];
  const [t1, t2] = [dari.slice(0, 4), sampai.slice(0, 4)];
  if (dari === sampai) return `${nama(dari)} ${t1}`;
  if (t1 === t2) return `${nama(dari)} – ${nama(sampai)} ${t2}`;
  return `${nama(dari)} ${t1} – ${nama(sampai)} ${t2}`;
}

/** Satu kotak bulan di dalam grid. */
function Sel({ terpilih, pratinjau, alasan, className, ...props }) {
  return (
    <button
      type="button"
      aria-disabled={alasan ? true : undefined}
      title={alasan ?? undefined}
      className={cn(
        'min-h-11 rounded-lg text-xs transition-colors sm:min-h-7',
        FOKUS,
        terpilih
          ? 'bg-[#99FF00] font-semibold text-secondary'
          : pratinjau
            ? 'bg-[#99FF00]/30 text-secondary'
            : alasan
              ? 'cursor-not-allowed bg-muted text-muted-foreground/50'
              : 'bg-[#E9EDEB] hover:brightness-95',
        className,
      )}
      {...props}
    />
  );
}

/** Tombol bulat kecil untuk panah dan tutup. */
function TombolBulat({ className, ...props }) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex size-11 items-center justify-center rounded-full hover:bg-muted disabled:opacity-30 disabled:hover:bg-transparent sm:size-7',
        FOKUS,
        className,
      )}
      {...props}
    />
  );
}

/** Dropdown tahun di kotak periode, isinya hanya tahun yang punya data. */
function PilihTahun({ tahun, semuaTahun, onPilih }) {
  const [buka, setBuka] = useState(false);
  const wadahRef = useRef(null);
  const tombolRef = useRef(null);
  const daftarRef = useRef(null);

  useEffect(() => {
    if (!buka) return undefined;
    daftarRef.current?.querySelector('[aria-selected=true]')?.focus();
    const klikLuar = (e) => !wadahRef.current?.contains(e.target) && setBuka(false);
    // Esc ditangkap lebih dulu supaya hanya menutup daftar ini, bukan seluruh kotak periode.
    const esc = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setBuka(false);
      tombolRef.current?.focus();
    };
    document.addEventListener('pointerdown', klikLuar);
    document.addEventListener('keydown', esc, true);
    return () => {
      document.removeEventListener('pointerdown', klikLuar);
      document.removeEventListener('keydown', esc, true);
    };
  }, [buka]);

  const tutup = () => {
    setBuka(false);
    tombolRef.current?.focus();
  };

  // Panah atas dan bawah berpindah tahun.
  const tombolKeyboard = (e) => {
    const opsi = [...daftarRef.current.querySelectorAll('[role=option]')];
    const i = opsi.indexOf(document.activeElement);
    const ke = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: opsi.length - 1 }[e.key];
    if (ke == null) return;
    e.preventDefault();
    opsi[Math.min(Math.max(ke, 0), opsi.length - 1)]?.focus();
  };

  if (semuaTahun.length < 2) return <span className="text-sm font-bold">{tahun}</span>;

  return (
    <div ref={wadahRef} className="relative">
      <button
        ref={tombolRef}
        type="button"
        onClick={() => setBuka((b) => !b)}
        aria-haspopup="listbox"
        aria-expanded={buka}
        aria-label={`Tahun ${tahun}`}
        className={cn(
          'inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-bold hover:bg-muted sm:min-h-7',
          buka && 'bg-muted',
          FOKUS,
        )}
      >
        {tahun}
        <ChevronDown
          className={cn('size-4 text-muted-foreground transition-transform', buka && 'rotate-180')}
          aria-hidden
        />
      </button>
      {buka && (
        <div
          ref={daftarRef}
          role="listbox"
          aria-label="Pilih tahun"
          onKeyDown={tombolKeyboard}
          className="absolute top-full left-1/2 z-10 mt-1 w-36 -translate-x-1/2 rounded-xl border border-border bg-background p-1.5 shadow-lg"
        >
          <p className="px-2 pt-0.5 pb-1 text-[11px] font-medium text-muted-foreground">
            Pilih tahun
          </p>
          <div className="max-h-72 overflow-y-auto">
            {semuaTahun.map((t) => (
              <button
                key={t}
                type="button"
                role="option"
                aria-selected={t === tahun}
                onClick={() => {
                  onPilih(t);
                  tutup();
                }}
                className={cn(
                  'flex min-h-11 w-full items-center justify-between rounded-lg px-2.5 text-sm sm:min-h-8',
                  t === tahun ? 'bg-[#99FF00] font-semibold text-secondary' : 'hover:bg-muted',
                  FOKUS,
                )}
              >
                {t}
                {t === tahun && <Check className="size-4" aria-hidden />}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Kotak pilih periode: klik bulan awal lalu bulan akhir (boleh lintas tahun, maks. 12 bulan),
 * atau satu bulan lalu Terapkan. Bulan tanpa data berwarna abu dan tidak bisa dipilih.
 * @param {{ dari: string, sampai: string, bulanBerjalan: string, bulanPertama: string|null,
 *   onTerapkan: (dari: string, sampai: string) => void, onTutup: () => void }} props
 */
export function KotakPeriode({ dari, sampai, bulanBerjalan, bulanPertama, onTerapkan, onTutup }) {
  const [pilihan, setPilihan] = useState({ awal: dari, akhir: sampai });
  const [tahun, setTahun] = useState(Number(sampai.slice(0, 4)));
  const [arah, setArah] = useState(null);
  const kotakRef = useRef(null);
  const semuaTahun = daftarTahun({ bulanBerjalan, bulanPertama });

  useEffect(() => kotakRef.current?.focus(), []);

  const { awal, akhir } = pilihan;
  const memilihAkhir = awal && !akhir;
  // Saat memilih bulan kedua, bulan di bawah kursor ikut menandai calon rentang.
  const ujungLain =
    akhir ?? (arah && !bulanTerkunci(arah, { bulanBerjalan, bulanPertama, awal }) ? arah : awal);
  const [mulai, selesai] = ujungLain < awal ? [ujungLain, awal] : [awal, ujungLain];
  const hasilSampai = akhir ?? awal;

  const pilih = (kunci) => {
    if (bulanTerkunci(kunci, { bulanBerjalan, bulanPertama, awal: memilihAkhir ? awal : null }))
      return;
    setPilihan((p) => klikBulan(p, kunci));
  };

  return (
    <div
      ref={kotakRef}
      role="dialog"
      aria-label="Pilih periode"
      tabIndex={-1}
      className="absolute top-full left-0 z-30 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-2xl border border-border bg-background p-3.5 shadow-lg outline-none sm:w-68"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Pilih periode</h2>
        <TombolBulat
          onClick={onTutup}
          aria-label="Tutup"
          className="sm:size-6 sm:border sm:border-border"
        >
          <X className="size-3.5" aria-hidden />
        </TombolBulat>
      </div>

      {/* Tahun */}
      <div className="mt-2 flex items-center justify-between">
        <TombolBulat
          onClick={() => setTahun((t) => t - 1)}
          disabled={tahun <= semuaTahun[0]}
          aria-label="Tahun sebelumnya"
        >
          <ChevronLeft className="size-4" aria-hidden />
        </TombolBulat>
        <PilihTahun tahun={tahun} semuaTahun={semuaTahun} onPilih={setTahun} />
        <TombolBulat
          onClick={() => setTahun((t) => t + 1)}
          disabled={tahun >= semuaTahun.at(-1)}
          aria-label="Tahun berikutnya"
        >
          <ChevronRight className="size-4" aria-hidden />
        </TombolBulat>
      </div>

      {/* Bulan */}
      <div className="mt-2 grid grid-cols-3 gap-1.5" onMouseLeave={() => setArah(null)}>
        {BULAN.map((bl) => {
          const kunci = `${tahun}-${bl}`;
          const dalam = kunci >= mulai && kunci <= selesai;
          // Rentang terpilih hijau penuh, calon rentang saat memilih bulan kedua lebih muda.
          const terpilih = kunci === awal || (dalam && !memilihAkhir);
          return (
            <Sel
              key={kunci}
              onClick={() => pilih(kunci)}
              onMouseEnter={() => setArah(kunci)}
              onFocus={() => setArah(kunci)}
              terpilih={terpilih}
              pratinjau={dalam && !terpilih}
              aria-pressed={terpilih}
              aria-label={namaBulan(kunci)}
              alasan={bulanTerkunci(kunci, {
                bulanBerjalan,
                bulanPertama,
                awal: memilihAkhir ? awal : null,
              })}
            >
              {bulanPendek(kunci)}
            </Sel>
          );
        })}
      </div>

      <div className="mt-3.5 flex items-center justify-between gap-3 border-t border-border pt-3">
        <div aria-live="polite" className="min-w-0">
          <p className="text-xs font-semibold">{rentangPanjang(awal, hasilSampai)}</p>
          <p className="text-[11px] text-muted-foreground">
            {jumlahBulan(awal, hasilSampai)} bulan dipilih
          </p>
        </div>
        <Button
          onClick={() => onTerapkan(awal, hasilSampai)}
          className="shrink-0 rounded-full bg-[#99FF00] px-4 text-xs text-secondary sm:min-h-7"
        >
          Terapkan
        </Button>
      </div>
    </div>
  );
}
