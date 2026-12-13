import { useEffect, useState } from 'react';

export const kurangiGerak = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Menulis --p (0 saat elemen baru masuk dari bawah layar, 1 saat sudah keluar di atas) ke elemen,
 * untuk animasi yang mengikuti guliran. Tanpa render ulang React.
 */
export function useProgresGulir(ref) {
  useEffect(() => {
    const el = ref.current;
    if (!el || kurangiGerak()) return;
    let raf = 0;
    const hitung = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const tinggi = window.innerHeight;
      const p = Math.min(1, Math.max(0, (tinggi - r.top) / (tinggi + r.height)));
      el.style.setProperty('--p', p.toFixed(3));
    };
    const minta = () => {
      if (!raf) raf = requestAnimationFrame(hitung);
    };
    hitung();
    window.addEventListener('scroll', minta, { passive: true });
    window.addEventListener('resize', minta);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', minta);
      window.removeEventListener('resize', minta);
    };
  }, [ref]);
}

/** true setelah elemen pertama kali terlihat di layar (hanya dipantau selama `aktif`). */
export function useTerlihat(ref, aktif) {
  const [terlihat, setTerlihat] = useState(false);
  useEffect(() => {
    if (!aktif || terlihat) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        setTerlihat(true);
      },
      { rootMargin: '0px 0px -8% 0px' },
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [ref, aktif, terlihat]);
  return terlihat;
}
