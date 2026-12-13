import { cn } from '@/lib/utils';

/**
 * Filter kecil di dalam satu tab (mis. Dilelang / Terjual, Mendekati / Melewati): pil abu dengan
 * pilihan aktif berlatar putih, angka di sebelah label.
 * @param {{ label: string, nilai: string, onPilih: (v: string) => void,
 *   pilihan: { nilai: string, label: string, jumlah?: number|null }[] }} props
 */
export function PilBagian({ label, nilai, onPilih, pilihan }) {
  return (
    <div role="group" aria-label={label} className="flex w-max gap-1 rounded-full bg-[#f5f7f6] p-1">
      {pilihan.map((p) => {
        const aktif = nilai === p.nilai;
        return (
          <button
            key={p.nilai || 'semua'}
            type="button"
            onClick={() => onPilih(p.nilai)}
            aria-pressed={aktif}
            className={cn(
              'inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold',
              aktif
                ? 'bg-white text-[#101828] shadow-[0_1px_2px_rgba(16,24,40,0.08)]'
                : 'text-[#667085] hover:text-[#101828]',
            )}
          >
            {p.label}
            <span className="font-medium text-[#667085] tabular-nums">{p.jumlah ?? '–'}</span>
          </button>
        );
      })}
    </div>
  );
}
