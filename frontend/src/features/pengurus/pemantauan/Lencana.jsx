import { cn } from '@/lib/utils';
import { RISIKO } from './prediksi';
import { teksPenanda } from './segmen';

// Urutan = tingkat keparahan, sama dengan back-end. [label lencana, gaya lencana, warna titik]
const PENANDA = {
  siap_lelang: ['Melewati batas lelang', 'bg-[#0e2a1a] text-white', 'bg-[#99ff00]'],
  mendekati_lelang: ['Mendekati batas lelang', 'bg-[#fdecec] text-[#dc2626]', 'bg-current'],
  menunggak: ['Menunggak', 'bg-[#fdecec] text-[#dc2626]', 'bg-current'],
  mendekati_jatuh_tempo: ['Mendekati jatuh tempo', 'bg-[#fef4e2] text-[#d97706]', 'bg-current'],
};
const LANCAR = ['Lancar', 'bg-[#e7f6ec] text-[#059638]', 'bg-current'];

const pil =
  'inline-flex items-center gap-1.5 rounded-full py-1 pr-3 pl-2.5 text-xs font-semibold whitespace-nowrap';

/** Lencana status pembayaran saat ini (Pemilik & pop up kontak); null = Lancar. */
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
 * Lencana prediksi risiko (FR-19): pil berwarna tanpa titik dan tanpa persen; pembaca layar
 * mendengar "Prediksi risiko tinggi".
 */
export function LencanaRisiko({ label, kelas }) {
  const r = RISIKO[label];
  if (!r) return null;
  return (
    <span className={cn(pil, 'px-3', r.gaya, kelas)}>
      <span className="sr-only">Prediksi risiko </span>
      {r.label}
    </span>
  );
}

/**
 * Status pembayaran di tabel Pemantauan: teks berwarna, tanpa latar dan tanpa titik.
 * Sengaja berbeda dari lencana Prediksi (pil berlatar) supaya dua kolom tidak tertukar.
 * @param {{ penanda: string|null, keterangan?: string }} props
 */
export function TandaPenanda({ penanda, keterangan }) {
  const [label, warna] = teksPenanda(penanda);
  return (
    <div className="min-w-0">
      <p className={cn('text-sm font-semibold', warna)}>{label}</p>
      {keterangan && <p className="mt-0.5 text-xs leading-[18px] text-[#667085]">{keterangan}</p>}
    </div>
  );
}
