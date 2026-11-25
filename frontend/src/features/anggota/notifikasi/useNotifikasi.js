import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { ambilNotifikasi } from '@/api/notifikasi';

/**
 * Data notifikasi bersama: lonceng & menu di AnggotaLayout dan halaman A05 (FR-38).
 * Modul: anggota · Penanggung jawab: Hafizh
 */
const JEDA = 60_000; // ms; cukup jarang untuk batas 300 permintaan per 15 menit

export const NotifikasiContext = createContext(null);
export const useNotifikasi = () => useContext(NotifikasiContext);

/**
 * Memuat notifikasi saat pindah halaman dan tiap satu menit selama tab terlihat.
 * Gagal memuat tidak menghalangi portal: data lama dipertahankan.
 * @returns {{ data: object[]|null, belumDibaca: number, galat: string|null, muat: () => Promise<void>,
 *   tandaiLokal: (id?: number) => void }}
 */
export function useMuatNotifikasi() {
  const { pathname } = useLocation();
  const [hasil, setHasil] = useState(null);
  const [galat, setGalat] = useState(null);

  const muat = useCallback(
    () =>
      ambilNotifikasi().then(
        (h) => {
          setHasil(h);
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

  /** Tandai dibaca di layar lebih dulu supaya lencana langsung berkurang; tanpa id = semua. */
  const tandaiLokal = useCallback((id) => {
    setHasil((h) => {
      if (!h) return h;
      const kena = (n) => !n.dibaca && (id === undefined || n.id === id);
      return {
        data: h.data.map((n) => (kena(n) ? { ...n, dibaca: true } : n)),
        belum_dibaca:
          id === undefined ? 0 : Math.max(0, h.belum_dibaca - h.data.filter(kena).length),
      };
    });
  }, []);

  return {
    data: hasil?.data ?? null,
    belumDibaca: hasil?.belum_dibaca ?? 0,
    galat,
    muat,
    tandaiLokal,
  };
}
