import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

/**
 * Kartu untuk satu grafik, lengkap dengan kerangka saat memuat dan tombol coba lagi saat gagal
 * (NFR-01).
 * @param {{ judul: string, saran?: (data: any) => string, hasil: object,
 *   children: (data: any) => any }} props
 */
export function KartuAnalitik({ judul, saran, hasil, className, children }) {
  const { data, memuat, galat, muatUlang } = hasil;

  let isi;
  if (galat) isi = <Gagal pesan={galat} memuat={memuat} onCobaLagi={muatUlang} />;
  else if (!data) isi = <div className="h-48 animate-pulse rounded-xl bg-muted" />;
  else isi = children(data);

  return (
    <section
      className={cn('flex min-w-0 flex-col rounded-2xl bg-white p-4', className)}
      aria-busy={memuat}
    >
      <h2 className="text-sm font-semibold">{judul}</h2>
      <div className={cn('mt-3 flex-1', memuat && data && 'opacity-60')}>{isi}</div>
      {data && saran && <p className="mt-3 text-xs font-medium text-[#0B5D2A]">→ {saran(data)}</p>}
    </section>
  );
}

export function Legenda({ butir, className }) {
  return (
    <ul className={cn('flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground', className)}>
      {butir.map(({ label, warna }) => (
        <li key={label} className="flex items-center gap-1.5">
          <span className="h-2 w-3 rounded-sm" style={{ backgroundColor: warna }} />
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
