import { useEffect, useState } from 'react';

const KUERI = '(prefers-reduced-motion: reduce)';

const cocok = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(KUERI).matches
    : false;

/** true bila pengguna memilih "kurangi gerak" di perangkatnya; ikut berubah saat pengaturan diganti. */
export function useKurangiGerak() {
  const [kurangi, setKurangi] = useState(cocok);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const media = window.matchMedia(KUERI);
    const saatBerubah = () => setKurangi(media.matches);
    media.addEventListener('change', saatBerubah);
    return () => media.removeEventListener('change', saatBerubah);
  }, []);

  return kurangi;
}
