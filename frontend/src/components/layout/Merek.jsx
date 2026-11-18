import { Gem } from 'lucide-react';

/**
 * Logo + nama koperasi di panel hijau (Figma A01, A02).
 * @param {{ subjudul: string }} props mis. "Charta Sejahtera" atau "Portal Anggota"
 */
export function Merek({ subjudul }) {
  return (
    <div className="flex items-center gap-3">
      {/* TODO(menunggu logo resmi): ganti ikon sementara ini dengan berkas logo KSP Cempaka. */}
      <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-white text-secondary">
        <Gem className="size-6" aria-hidden />
      </span>
      <span>
        <span className="block font-heading text-lg font-bold text-white">KSP Cempaka</span>
        <span className="block text-sm text-primary">{subjudul}</span>
      </span>
    </div>
  );
}
