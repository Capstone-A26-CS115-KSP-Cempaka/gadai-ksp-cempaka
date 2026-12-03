import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Tautan kembali ke landing page (halaman Masuk & Daftar). */
export function KembaliKeLanding({ className }) {
  return (
    <Link
      to="/"
      className={cn(
        'inline-flex min-h-11 items-center gap-2 rounded-full pr-3 text-sm font-semibold text-muted-foreground transition hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        className,
      )}
    >
      <ArrowLeft className="size-4" aria-hidden /> Kembali ke beranda
    </Link>
  );
}
