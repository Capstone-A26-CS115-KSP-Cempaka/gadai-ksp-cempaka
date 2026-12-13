import { Fragment } from 'react';
import { AlertCircle, ArrowRight, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useKunciTampil } from './useAnalitik';

/**
 * Kartu untuk satu grafik, lengkap dengan kerangka saat memuat dan tombol coba lagi saat gagal
 * (NFR-01). Isi grafik dibuat ulang setiap data periode baru selesai dimuat (useKunciTampil),
 * supaya animasi masuk diputar lagi.
 * Kartu memakai subgrid tiga baris (judul, grafik, insight) dari grid induknya, jadi judul dan
 * insight kartu-kartu yang bersebelahan tetap sejajar walau tinggi grafik/teksnya berbeda.
 * Grid induk cukup `grid` biasa (lihat TabRingkasan dan TabSegmen).
 * @param {{ judul: string | ((data: any|null) => string), hasil: object,
 *   children: (data: any) => any,
 *   keterangan?: (data: any) => string, saran?: (data: any) => string,
 *   aksi?: (data: any) => any, pilihan?: object }} props
 *   judul fungsi = judul ikut data (mis. periode); dipanggil dengan null saat data belum ada.
 *   keterangan = periode/cakupan data di bawah judul; aksi = tombol di samping saran;
 *   pilihan = { nilai, opsi: [[kunci, label]], onUbah } untuk berganti tampilan grafik.
 */
export function KartuAnalitik({
  judul,
  keterangan,
  saran,
  aksi,
  pilihan,
  hasil,
  className,
  children,
}) {
  const { data, memuat, galat, muatUlang } = hasil;
  const teksJudul = typeof judul === 'function' ? judul(data ?? null) : judul;
  const kunciTampil = useKunciTampil(hasil);

  let isi;
  if (galat) isi = <Gagal pesan={galat} memuat={memuat} onCobaLagi={muatUlang} />;
  else if (!data) isi = <div className="h-48 animate-pulse rounded-xl bg-muted" />;
  else isi = <Fragment key={kunciTampil}>{children(data)}</Fragment>;

  return (
    <section
      className={cn(
        'row-span-3 grid min-w-0 grid-rows-subgrid gap-y-3 rounded-2xl bg-white p-4',
        className,
      )}
      aria-busy={memuat}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-heading text-base font-bold">{teksJudul}</h2>
          {keterangan && data && (
            <p className="mt-1 text-xs font-medium text-muted-foreground">{keterangan(data)}</p>
          )}
        </div>
        {pilihan && <Pilihan {...pilihan} label={`Tampilan ${teksJudul}`} />}
      </div>
      <div className={cn('min-w-0', memuat && data && 'opacity-60')}>{isi}</div>
      {data && !galat && (saran || aksi) && (
        <div className="flex flex-wrap content-start items-start gap-x-3 gap-y-2">
          {saran && <Insight isi={saran(data)} />}
          {aksi?.(data)}
        </div>
      )}
    </section>
  );
}

/**
 * Tombol pilihan bersebelahan (mis. Per jenis / Per pinjaman, 3/6/12 bln). Tombol tekan
 * (aria-pressed), bukan radio: cukup Tab tanpa tombol panah. Gaya sama dengan PilBagian Pemantauan.
 */
export function Pilihan({ nilai, opsi, onUbah, label, className }) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('flex gap-0.5 rounded-lg bg-[#E9EDEB] p-0.5', className)}
    >
      {opsi.map(([kunci, teks]) => (
        <button
          key={kunci}
          type="button"
          aria-pressed={nilai === kunci}
          onClick={() => onUbah(kunci)}
          className={cn(
            'min-h-11 rounded-lg px-3 text-xs font-semibold sm:min-h-6',
            // Teks tidak aktif #475467: kontras 6,5:1 di atas #E9EDEB (WCAG AA ≥ 4,5).
            nilai === kunci ? 'bg-[#99FF00] text-secondary' : 'text-[#475467]',
          )}
        >
          {teks}
        </button>
      ))}
    </div>
  );
}

/** Saran di bawah grafik: anak panah, label Insight, lalu keterangannya, berwarna hijau tua. */
function Insight({ isi }) {
  return (
    <p className="flex min-w-0 flex-1 gap-1.5 text-xs font-medium text-secondary">
      <ArrowRight className="mt-px size-3.5 shrink-0" aria-hidden />
      <span className="min-w-0">
        <span className="font-bold">Insight:</span> {/[.!?]$/.test(isi) ? isi : `${isi}.`}
      </span>
    </p>
  );
}

/** Butir legenda: kotak warna, atau garis putus-putus bila `putus` (mis. rata-rata). */
export function Legenda({ butir, className }) {
  return (
    <ul className={cn('flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground', className)}>
      {butir.map(({ label, warna, putus }) => (
        <li key={label} className="flex items-center gap-1.5">
          {putus ? (
            <span className="w-4 border-t-[1.5px] border-dashed" style={{ borderColor: warna }} />
          ) : (
            <span className="h-2 w-3 rounded-sm" style={{ backgroundColor: warna }} />
          )}
          {label}
        </li>
      ))}
    </ul>
  );
}

function Gagal({ pesan, memuat, onCobaLagi }) {
  return (
    <div className="flex h-48 flex-col items-center justify-center gap-3 rounded-xl bg-muted px-4 text-center">
      <AlertCircle className="size-6 text-destructive" aria-hidden />
      <div>
        <p className="text-sm font-semibold">Data belum dapat dimuat</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{pesan}</p>
      </div>
      <Button variant="outline" loading={memuat} onClick={onCobaLagi}>
        {!memuat && <RefreshCw className="size-4" aria-hidden />} Coba lagi
      </Button>
    </div>
  );
}
