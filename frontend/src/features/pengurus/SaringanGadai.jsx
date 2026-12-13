import { useEffect, useState } from 'react';
import { Filter } from 'lucide-react';
import { api } from '@/api/axios';
import { cn } from '@/lib/utils';
import { PilihanBulat } from './PilihanBulat';
import { PILIHAN_TEMPO } from './tempo';

/**
 * Saringan jenis barang (FR-11) untuk Pemantauan pengurus, plus jatuh tempo untuk Transaksi
 * pemilik (`pil`). Jatuh tempo memakai pilihan siap pakai (bukan kalender bawaan peramban yang
 * berbahasa Inggris) dan hanya tampil bila `onTempo` diberikan.
 */

let janjiJenis = null;

/** Bungkus select jadi pil berikon corong (Figma P04 Transaksi Pemilik). */
export function PilSaring({ children }) {
  return (
    <span className="relative inline-flex">
      <Filter
        className="pointer-events-none absolute top-1/2 left-4 size-3.5 -translate-y-1/2 fill-current text-[#101828] max-sm:left-3 max-sm:size-3"
        aria-hidden
      />
      {children}
    </span>
  );
}
export const kelasPil =
  'min-h-11 appearance-none rounded-full border border-border bg-white pr-4 pl-9 text-sm font-semibold text-[#101828] max-sm:min-h-9 max-sm:pr-3 max-sm:pl-8 max-sm:text-xs';

export function SaringanGadai({ jenis, tempo = '', onJenis, onTempo, kelas, pil = false }) {
  const [daftarJenis, setDaftarJenis] = useState([]);
  useEffect(() => {
    let usang = false;
    janjiJenis ??= api.get('/master-data/jenis').then(
      (r) => r.data.data,
      () => {
        janjiJenis = null;
        return [];
      },
    );
    janjiJenis.then((d) => !usang && setDaftarJenis(d));
    return () => {
      usang = true;
    };
  }, []);

  // Pemantauan: dropdown bulat kustom berpanah (PilihanBulat), jenis barang saja.
  if (!pil) {
    return (
      <PilihanBulat
        label="Jenis barang"
        value={String(jenis ?? '')}
        onChange={onJenis}
        kelas={kelas}
        pilihan={[
          { nilai: '', label: 'Semua jenis' },
          ...daftarJenis.map((j) => ({ nilai: String(j.id), label: j.nama })),
        ]}
      />
    );
  }

  // Transaksi pemilik: pil berikon corong (Figma P04).
  const gaya = cn(kelasPil, kelas);
  return (
    <>
      <PilSaring>
        <select
          aria-label="Jenis barang"
          value={jenis}
          onChange={(e) => onJenis(e.target.value)}
          className={gaya}
        >
          <option value="">Semua jenis</option>
          {daftarJenis.map((j) => (
            <option key={j.id} value={j.id}>
              {j.nama}
            </option>
          ))}
        </select>
      </PilSaring>
      {onTempo && (
        <PilSaring>
          <select
            aria-label="Jatuh tempo"
            value={tempo}
            onChange={(e) => onTempo(e.target.value)}
            className={gaya}
          >
            {PILIHAN_TEMPO.map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </PilSaring>
      )}
    </>
  );
}
