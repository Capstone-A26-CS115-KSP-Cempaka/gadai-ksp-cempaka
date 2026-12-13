import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Kartu untuk satu grafik, lengkap dengan kerangka saat memuat dan tombol coba lagi saat gagal
 * (NFR-01).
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

  let isi;
  if (galat) isi = <Gagal pesan={galat} memuat={memuat} onCobaLagi={muatUlang} />;
  else if (!data) isi = <div className="h-48 animate-pulse rounded-xl bg-muted" />;
  else isi = children(data);

  return (
    <section
      className={cn('flex min-w-0 flex-col rounded-2xl bg-white p-4', className)}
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
      <div className={cn('mt-3 flex-1', memuat && data && 'opacity-60')}>{isi}</div>
      {data && !galat && (saran || aksi) && (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {saran && <Artinya isi={saran(data)} />}
          {aksi?.(data)}
        </div>
      )}
    </section>
  );
}

/** Tombol pilihan bersebelahan (mis. Per jenis / Per pinjaman, 3/6/12 bln). */
export function Pilihan({ nilai, opsi, onUbah, label, className }) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('flex gap-0.5 rounded-lg bg-[#E9EDEB] p-0.5', className)}
    >
      {opsi.map(([kunci, teks]) => (
        <button
          key={kunci}
          type="button"
          role="radio"
          aria-checked={nilai === kunci}
          onClick={() => onUbah(kunci)}
          className={cn(
            'min-h-11 rounded-lg px-3 text-xs font-semibold sm:min-h-6',
            nilai === kunci ? 'bg-[#99FF00] text-secondary' : 'text-muted-foreground',
          )}
        >
          {teks}
        </button>
      ))}
    </div>
  );
}

/** Kotak saran di bawah grafik. */
function Artinya({ isi }) {
  return (
    <div className="min-w-0 flex-1 rounded-xl bg-[#F2FFE0] px-3 py-2.5 text-xs">
      <p className="font-semibold text-[#0B5D2A]">Artinya</p>
      <p className="mt-1 font-medium">{/[.!?]$/.test(isi) ? isi : `${isi}.`}</p>
    </div>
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
