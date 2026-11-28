import { isiTooltip } from './tooltip.js';

/**
 * Isi `<Tooltip content>` Recharts untuk grafik analitik. Baris dibaca dari payload (bukan dari
 * indeks) supaya tetap benar saat jumlah batang berubah.
 * Judul = baris.judulTooltip ?? baris.nama; baris angka dari `seri` (judul + format persis);
 * `detail(baris)` = keterangan tambahan kecil di bawahnya.
 * @param {{ active?: boolean, payload?: Array<{ payload: object }>,
 *   seri: Array<{ kunci: string, judul: string, format: (v: number) => string }>,
 *   detail?: (baris: object) => string }} props
 */
export function TooltipGrafik({ active, payload, seri, detail }) {
  const baris = active && payload?.length ? payload[0].payload : null;
  if (!baris) return null;
  const tambahan = detail?.(baris);
  return (
    <div className="max-w-64 rounded-xl border border-border bg-white px-3 py-2 text-xs shadow-md">
      <p className="font-semibold">{baris.judulTooltip ?? baris.nama}</p>
      <dl className="mt-1 space-y-0.5">
        {isiTooltip(baris, seri).map(({ judul, teks }) => (
          <div key={judul} className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{judul}</dt>
            <dd className="font-heading font-semibold tabular-nums">{teks}</dd>
          </div>
        ))}
      </dl>
      {tambahan && <p className="mt-1 text-muted-foreground">{tambahan}</p>}
    </div>
  );
}
