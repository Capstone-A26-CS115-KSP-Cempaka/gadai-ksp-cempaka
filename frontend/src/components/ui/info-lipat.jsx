import { useState } from 'react';
import { Info, X } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Catatan info versi HP (Figma "Info lipat"): tertutup jadi pil "Info", terbuka saat diketuk,
 * ketuk lagi atau × untuk menutup. Hanya tampil di bawah 640 px; kotak info versi layar lebar
 * tetap dipakai halaman (beri kelas `max-sm:hidden`).
 * @param {{ children: any, className?: string }} props
 */
export function InfoLipat({ children, className }) {
  const [buka, setBuka] = useState(false);
  return (
    <div className={cn('sm:hidden', className)}>
      <button
        type="button"
        onClick={() => setBuka((b) => !b)}
        aria-expanded={buka}
        aria-label={buka ? 'Tutup info' : 'Buka info'}
        className={cn(
          'flex bg-[#e8f0fe] text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
          buka
            ? 'w-full items-start gap-2.5 rounded-2xl px-3.5 py-3'
            : 'w-fit items-center gap-1.5 rounded-full py-1.5 pr-3 pl-2',
        )}
      >
        <Info className={cn('shrink-0 text-[#2563eb]', buka ? 'size-4.5' : 'size-4')} aria-hidden />
        {buka ? (
          <>
            <span className="min-w-0 flex-1 text-[13px] leading-4.5 text-foreground">
              {children}
            </span>
            <X className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </>
        ) : (
          <span className="text-xs leading-4 font-semibold text-[#2563eb]">Info</span>
        )}
      </button>
    </div>
  );
}
