import logo from '@/assets/logo-ksp-cempaka.png';
import { cn } from '@/lib/utils';

/**
 * Logo + nama koperasi di panel hijau (Figma A01, A02) atau di sidebar putih (`terang`).
 * @param {{ subjudul: string, terang?: boolean }} props subjudul mis. "Charta Sejahtera" atau "Portal Anggota"
 */
export function Merek({ subjudul, terang = false }) {
  return (
    <div className="flex items-center gap-3">
      <span
        className={cn(
          'flex size-12 shrink-0 items-center justify-center rounded-2xl bg-white p-2',
          terang && 'border border-border',
        )}
      >
        <img src={logo} alt="Logo KSP Cempaka" className="size-full object-contain" />
      </span>
      <span>
        <span
          className={cn(
            'block font-heading text-lg font-bold',
            terang ? 'text-foreground' : 'text-white',
          )}
        >
          KSP Cempaka
        </span>
        <span className={cn('block text-sm', terang ? 'text-success' : 'text-primary')}>
          {subjudul}
        </span>
      </span>
    </div>
  );
}
