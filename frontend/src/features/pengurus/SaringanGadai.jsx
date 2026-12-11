import { useEffect, useState } from 'react';
import { api } from '@/api/axios';
import { PILIHAN_TEMPO } from './tempo';

/**
 * Saringan jenis barang & jatuh tempo (FR-11) untuk Pemantauan pengurus dan Transaksi pemilik.
 * Jatuh tempo memakai pilihan siap pakai (bukan kalender bawaan peramban yang berbahasa Inggris).
 */

let janjiJenis = null;

export function SaringanGadai({ jenis, tempo, onJenis, onTempo, kelas = '' }) {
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

  const gaya = `min-h-11 rounded-full border border-border bg-white px-4 text-sm font-medium ${kelas}`;
  return (
    <>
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
    </>
  );
}
