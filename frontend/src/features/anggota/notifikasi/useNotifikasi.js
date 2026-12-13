import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ambilJumlahNotifikasi } from '@/api/notifikasi';

/**
 * Data notifikasi bersama: lonceng & menu di AnggotaLayout dan halaman A05 (FR-38).
 * Modul: anggota · Penanggung jawab: Hafizh
 */
const JEDA = 60_000; // ms; cukup jarang untuk batas 300 permintaan per 15 menit

export const NotifikasiContext = createContext(null);
export const useNotifikasi = () => useContext(NotifikasiContext);

/**
 * Memuat jumlah belum dibaca saat pindah halaman dan tiap satu menit selama tab terlihat.
 * Hanya hitungan; daftarnya dimuat per halaman oleh halaman Notifikasi.
 * Gagal memuat tidak menghalangi portal: angka lama dipertahankan.
 * @returns {{ belumDibaca: number, galat: string|null, muat: () => Promise<void>,
 *   kurangiLokal: (n?: number) => void }}
 */
export function useMuatNotifikasi() {
  const { pathname } = useLocation();
  const [belumDibaca, setBelumDibaca] = useState(0);
  const [galat, setGalat] = useState(null);

  const muat = useCallback(
    () =>
      ambilJumlahNotifikasi().then(
        (h) => {
          setBelumDibaca(h.belum_dibaca);
          setGalat(null);
        },
        (err) => setGalat(err.message),
      ),
    [],
  );
  useEffect(() => {
    muat();
  }, [muat, pathname]);
  useEffect(() => {
    const id = setInterval(() => {
      if (!document.hidden) muat();
    }, JEDA);
    return () => clearInterval(id);
  }, [muat]);

  /** Kurangi lencana di layar lebih dulu supaya langsung berubah; tanpa n = semua dibaca. */
  const kurangiLokal = useCallback(
    (n) => setBelumDibaca((b) => (n === undefined ? 0 : Math.max(0, b - n))),
    [],
  );

  return { belumDibaca, galat, muat, kurangiLokal };
}
