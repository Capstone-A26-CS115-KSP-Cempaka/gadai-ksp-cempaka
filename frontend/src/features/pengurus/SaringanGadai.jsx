import { useEffect, useState } from 'react';
import { api } from '@/api/axios';
import { PilihanBulat } from './PilihanBulat';
import { PILIHAN_TEMPO } from './tempo';

/**
 * Saringan jenis barang (FR-11) untuk Pengurus dan Pemilik, plus jatuh tempo bila `onTempo`
 * diberikan (Transaksi pemilik). Jatuh tempo memakai pilihan siap pakai, bukan kalender bawaan
 * peramban yang berbahasa Inggris.
 */

let janjiJenis = null;

export function SaringanGadai({ jenis, tempo = '', onJenis, onTempo, kelas }) {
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

  // Dropdown bulat berpanah (PilihanBulat), sama di Pengurus dan Pemilik.
  return (
    <>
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
      {onTempo && (
        <PilihanBulat
          label="Jatuh tempo"
          value={tempo}
          onChange={onTempo}
          kelas={kelas}
          pilihan={PILIHAN_TEMPO.map(([nilai, label]) => ({ nilai, label }))}
        />
      )}
    </>
  );
}
