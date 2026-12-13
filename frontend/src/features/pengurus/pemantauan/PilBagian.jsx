import { cn } from '@/lib/utils';

/**
 * Filter kecil di dalam satu tab (mis. Dilelang / Terjual, Mendekati / Melewati). Gayanya sama dengan
 * pilihan rentang 3/6/12 bln di Analitik pemilik (Pilihan di KartuAnalitik): wadah abu, pilihan aktif
 * hijau terang, dengan angka di sebelah label ("–" saat memuat). Tombol tekan (aria-pressed),
 * bukan radio: cukup Tab tanpa tombol panah.
 * @param {{ label: string, nilai: string, onPilih: (v: string) => void,
 *   pilihan: { nilai: string, label: string, jumlah?: number|null }[] }} props
 */
export function PilBagian({ label, nilai, onPilih, pilihan }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex w-max gap-0.5 rounded-lg bg-[#E9EDEB] p-0.5 sm:min-h-[38px] sm:p-1"
    >
      {pilihan.map((p) => {
        const aktif = nilai === p.nilai;
        return (
          <button
            key={p.nilai || 'semua'}
            type="button"
            aria-pressed={aktif}
            onClick={() => onPilih(p.nilai)}
            className={cn(
              'inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold sm:min-h-6',
              // Teks tidak aktif #475467: kontras 6,5:1 di atas #E9EDEB (WCAG AA ≥ 4,5).
              aktif ? 'bg-[#99FF00] text-secondary' : 'text-[#475467]',
            )}
          >
            {p.label}
            {/* Angka ikut warna label (kontras tetap aman), dibedakan lewat ketebalan huruf. */}
            <span className="font-medium tabular-nums">{p.jumlah ?? '–'}</span>
          </button>
        );
      })}
    </div>
  );
}
