import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

/**
 * Chip profil: inisial + nama + keterangan peran (topbar portal anggota & navbar landing).
 * @param {{ to: string, nama: string, sub: string, className?: string, teksClassName?: string }} props
 */
export function ChipProfil({ to, nama, sub, className, teksClassName = 'hidden sm:block' }) {
  const inisial = nama
    .split(/\s+/)
    .map((k) => k[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <Link
      to={to}
      aria-label={`Profil ${nama}`}
      className={cn(
        'flex min-w-0 shrink-0 items-center gap-3 rounded-full bg-background p-1 text-foreground hover:bg-muted lg:pr-4',
        className,
      )}
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-success/10 font-heading text-sm font-bold text-success">
        {inisial}
      </span>
      <span className={cn('min-w-0 text-left text-sm leading-tight', teksClassName)}>
        <span className="block truncate font-semibold">{nama}</span>
        <span className="block truncate text-xs text-muted-foreground">{sub}</span>
      </span>
    </Link>
  );
}
