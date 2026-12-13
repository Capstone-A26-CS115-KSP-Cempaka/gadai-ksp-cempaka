import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { api } from '@/api/axios';
import { cn } from '@/lib/utils';
import { PILIHAN_TEMPO } from './tempo';

/**
 * Saringan jenis barang & jatuh tempo (FR-11) untuk Pemantauan pengurus dan Transaksi pemilik.
 * Jatuh tempo memakai pilihan siap pakai (bukan kalender bawaan peramban yang berbahasa Inggris);
 * saringan ini hanya tampil bila `onTempo` diberikan (Pemantauan tidak memakainya).
 */

let janjiJenis = null;

// Gaya bawaan (Transaksi pemilik); halaman lain boleh menggantinya lewat `kelas`.
const GAYA_BAWAAN = 'border border-border text-sm font-medium';

/**
 * Dropdown bulat dengan panah sendiri (panah bawaan peramban berbeda-beda bentuk & letaknya).
 * `titik` = kelas warna titik di kiri teks, mis. warna label risiko yang sedang dipilih.
 * @param {{ label: string, value: string, onChange: (v: string) => void, titik?: string,
 *   kelas?: string, children: any }} props
 */
export function PilihanBulat({ label, value, onChange, titik, kelas = GAYA_BAWAAN, children }) {
  return (
    <span className="relative inline-flex items-center">
      {titik && (
        <span
          className={cn('pointer-events-none absolute left-4 size-2 rounded-full', titik)}
          aria-hidden
        />
      )}
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          'min-h-11 cursor-pointer appearance-none rounded-full bg-white pr-10 pl-4',
          titik && 'pl-8',
          kelas,
        )}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-4 size-4 text-[#667085]"
        aria-hidden
      />
    </span>
  );
}

export function SaringanGadai({ jenis, tempo = '', onJenis, onTempo, kelas = GAYA_BAWAAN }) {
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

  return (
    <>
      <PilihanBulat label="Jenis barang" value={jenis} onChange={onJenis} kelas={kelas}>
        <option value="">Semua jenis</option>
        {daftarJenis.map((j) => (
          <option key={j.id} value={j.id}>
            {j.nama}
          </option>
        ))}
      </PilihanBulat>
      {onTempo && (
        <PilihanBulat label="Jatuh tempo" value={tempo} onChange={onTempo} kelas={kelas}>
          {PILIHAN_TEMPO.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </PilihanBulat>
      )}
    </>
  );
}
