import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

// Komponen kecil bersama halaman Anggota & Profil Anggota. Penanggung jawab: Daniel.

export const Memuat = () => (
  <p className="flex items-center gap-2 text-sm text-[#667085]">
    <Loader2 className="size-4 animate-spin" aria-hidden /> Memuat data…
  </p>
);

const WARNA = {
  hijau: 'bg-[#e7f6ec] text-[#059638]',
  merah: 'bg-[#fdecec] text-[#dc2626]',
  biru: 'bg-[#e8f0fe] text-[#2563eb]',
  abu: 'bg-[#f5f7f6] text-[#667085]',
  gelap: 'bg-[#0e2a1a] text-[#99ff00]',
};

/** Lencana bertitik (komponen "Tag" Figma). */
export function Tag({ warna = 'abu', children }) {
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-full py-1 pr-3 pl-2.5 text-xs font-semibold whitespace-nowrap',
        WARNA[warna],
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {children}
    </span>
  );
}

/** Baris label kiri, nilai kanan. */
export function Baris({ label, children, className }) {
  return (
    <div className="flex items-start gap-2 text-sm">
      <dt className="flex-1 text-[#667085]">{label}</dt>
      <dd
        className={cn(
          'max-w-[60%] text-right font-medium wrap-break-word text-[#101828]',
          className,
        )}
      >
        {children}
      </dd>
    </div>
  );
}
