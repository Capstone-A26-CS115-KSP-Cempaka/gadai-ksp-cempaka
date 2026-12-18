import { Phone } from 'lucide-react';
import { cn } from '@/lib/utils';

// Isi sel tabel rincian pop-up (lihat rincian.jsx). Telepon sama dengan DaftarAnggotaRfm.

export function Telepon({ nomor }) {
  if (!nomor) return <span className="text-muted-foreground">-</span>;
  return (
    <a
      href={`tel:${nomor}`}
      className="inline-flex min-h-11 items-center gap-1.5 font-medium whitespace-nowrap text-[#0B5D2A] hover:underline sm:min-h-0"
    >
      <Phone className="size-3.5" aria-hidden /> {nomor}
    </a>
  );
}

export const Dua = ({ atas, bawah, tebal = false, className }) => (
  <div className={className}>
    <p className={cn(tebal && 'font-semibold', 'text-[#101828]')}>{atas}</p>
    {bawah && <p className="text-xs text-muted-foreground">{bawah}</p>}
  </div>
);

export const Lencana = ({ children }) => (
  <span className="ml-1.5 rounded-full bg-[#FEF0C7] px-1.5 py-0.5 text-[10px] font-semibold text-[#B54708]">
    {children}
  </span>
);
