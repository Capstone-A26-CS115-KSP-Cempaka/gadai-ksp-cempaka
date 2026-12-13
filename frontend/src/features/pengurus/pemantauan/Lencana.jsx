import { cn } from '@/lib/utils';
import { RISIKO } from './prediksi';

// Urutan = tingkat keparahan, sama dengan back-end. [label lencana, gaya lencana, warna titik]
const PENANDA = {
  siap_lelang: ['Siap lelang', 'bg-[#0e2a1a] text-white', 'bg-[#99ff00]'],
  mendekati_lelang: ['Batas lelang', 'bg-[#fdecec] text-[#dc2626]', 'bg-current'],
  menunggak: ['Menunggak', 'bg-[#fdecec] text-[#dc2626]', 'bg-current'],
  mendekati_jatuh_tempo: ['Jatuh tempo dekat', 'bg-[#fef4e2] text-[#d97706]', 'bg-current'],
};
const LANCAR = ['Lancar', 'bg-[#e7f6ec] text-[#059638]', 'bg-current'];

const pil =
  'inline-flex items-center gap-1.5 rounded-full py-1 pr-3 pl-2.5 text-xs font-semibold whitespace-nowrap';

/** Lencana penanda (kondisi pembayaran saat ini); null = Lancar. */
export function Lencana({ penanda }) {
  const [label, gaya, titik] = PENANDA[penanda] ?? LANCAR;
  return (
    <span className={cn(pil, gaya)}>
      <span className={cn('size-1.5 rounded-full', titik)} aria-hidden />
      {label}
    </span>
  );
}

/**
 * Lencana prediksi risiko (FR-19), bentuknya sama dengan lencana penanda supaya sejajar dibaca
 * "sekarang → nanti". Tanpa persen; pembaca layar mendengar "Prediksi risiko tinggi".
 */
export function LencanaRisiko({ label }) {
  const r = RISIKO[label];
  if (!r) return null;
  return (
    <span className={cn(pil, r.gaya)}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      <span className="sr-only">Prediksi risiko </span>
      {r.label}
    </span>
  );
}
