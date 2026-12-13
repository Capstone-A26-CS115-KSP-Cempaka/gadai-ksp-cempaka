import { Link } from 'react-router-dom';
import { MessageSquareText } from 'lucide-react';
import logo from '@/assets/logo-ksp-cempaka.png';
import { IkonLonceng, IkonMenu } from '@/features/pengurus/ikon';
import { cn } from '@/lib/utils';

/**
 * Navbar atas versi HP (Figma "Navbar Web Mobile"): logo, nama koperasi + sub, lalu aksi di kanan.
 * Menempel saat halaman digulir. Dipakai portal anggota, pengurus, pemilik, dan halaman publik (daftar).
 * @param {{ sub: string, beranda?: string, notifikasi?: { to: string, belumDibaca: number },
 *   onMenu?: () => void, children?: any, className?: string }} props
 *   children: aksi tambahan di kanan (mis. pil "Bantuan" untuk calon anggota).
 */
export function NavbarMobile({ sub, beranda = '/', notifikasi, onMenu, children, className }) {
  return (
    <header
      className={cn(
        'sticky top-0 z-30 flex h-16 items-center gap-2.5 border-b border-border bg-background pr-3 pl-4',
        className,
      )}
    >
      <Link
        to={beranda}
        className="flex min-w-0 items-center gap-2.5 rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted p-1">
          <img src={logo} alt="" className="size-full object-contain" />
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm leading-5 font-semibold">KSP Cempaka</span>
          <span className="block truncate text-xs leading-4 font-medium text-[#0b5d2a]">{sub}</span>
        </span>
      </Link>
      <span className="flex-1" />
      {children}
      {notifikasi && (
        <Link
          to={notifikasi.to}
          aria-label={
            notifikasi.belumDibaca
              ? `Notifikasi, ${notifikasi.belumDibaca} belum dibaca`
              : 'Notifikasi'
          }
          className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-border"
        >
          <IkonLonceng className="size-4.5 text-foreground" />
          {notifikasi.belumDibaca > 0 && (
            <span
              aria-hidden
              className="absolute top-2.5 right-2.5 size-2 rounded-full bg-destructive ring-2 ring-muted"
            />
          )}
        </Link>
      )}
      {onMenu && (
        <button
          type="button"
          onClick={onMenu}
          aria-label="Buka menu"
          className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-secondary hover:brightness-125"
        >
          <IkonMenu className="size-4.5 text-[#99ff00]" />
        </button>
      )}
    </header>
  );
}

/** Pil "Bantuan" di navbar calon anggota: menuju kontak koperasi di halaman depan. */
export function PilBantuan() {
  return (
    <Link
      to="/#kontak"
      className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full bg-muted px-3 text-xs font-semibold hover:bg-border"
    >
      <MessageSquareText className="size-3.5" aria-hidden />
      Bantuan
    </Link>
  );
}
