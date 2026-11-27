import { useCallback, useEffect, useState } from 'react';

/**
 * Pemicu pembaruan data latar belakang. `versi` naik tiap `ms` selama `aktif` dan tab browser
 * terlihat; saat tab kembali terlihat langsung naik sekali. `segarkan` (tombol Muat ulang)
 * selalu bisa dipakai, walau `aktif` false.
 * @returns {{ versi: number, segarkan: () => void }}
 */
export function useSegarkan(aktif, ms = 60_000) {
  const [versi, setVersi] = useState(0);
  const segarkan = useCallback(() => setVersi((v) => v + 1), []);

  useEffect(() => {
    if (!aktif) return undefined;
    let jam = null;
    const mulai = () => {
      clearInterval(jam);
      jam = setInterval(segarkan, ms);
    };
    const saatBerubah = () => {
      if (document.visibilityState === 'visible') {
        segarkan();
        mulai();
      } else {
        clearInterval(jam);
      }
    };
    if (document.visibilityState === 'visible') mulai();
    document.addEventListener('visibilitychange', saatBerubah);
    return () => {
      clearInterval(jam);
      document.removeEventListener('visibilitychange', saatBerubah);
    };
  }, [aktif, ms, segarkan]);

  return { versi, segarkan };
}
