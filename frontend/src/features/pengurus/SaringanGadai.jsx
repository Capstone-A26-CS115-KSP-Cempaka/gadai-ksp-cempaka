import { useEffect, useState } from 'react';
import { Filter } from 'lucide-react';
import { api } from '@/api/axios';
import { PILIHAN_TEMPO } from './tempo';

/**
 * Saringan jenis barang & jatuh tempo (FR-11) untuk Pemantauan pengurus dan Transaksi pemilik.
 * Jatuh tempo memakai pilihan siap pakai (bukan kalender bawaan peramban yang berbahasa Inggris);
 * saringan ini hanya tampil bila `onTempo` diberikan (Pemantauan tidak memakainya).
 */

let janjiJenis = null;

/** Bungkus select jadi pil berikon corong (Figma P04 Transaksi Pemilik). */
export function PilSaring({ children }) {
  return (
    <span className="relative inline-flex">
      <Filter
        className="pointer-events-none absolute top-1/2 left-4 size-3.5 -translate-y-1/2 fill-current text-[#101828]"
        aria-hidden
      />
      {children}
    </span>
  );
}
export const kelasPil =
  'min-h-11 appearance-none rounded-full border border-border bg-white pr-4 pl-9 text-sm font-semibold text-[#101828]';

const Polos = ({ children }) => children;

export function SaringanGadai({ jenis, tempo = '', onJenis, onTempo, kelas = '', pil = false }) {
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

  const gaya = pil
    ? `${kelasPil} ${kelas}`
    : `min-h-11 rounded-full border border-border bg-white px-4 text-sm font-medium ${kelas}`;
  const Bungkus = pil ? PilSaring : Polos;
  return (
    <>
      <Bungkus>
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
      </Bungkus>
      {onTempo && (
        <Bungkus>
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
        </Bungkus>
      )}
    </>
  );
}
