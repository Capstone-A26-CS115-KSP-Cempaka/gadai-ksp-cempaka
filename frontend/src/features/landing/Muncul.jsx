import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { kurangiGerak, useProgresGulir } from './animasi';

/** true setelah elemen pertama kali terlihat di layar (hanya dipantau selama `aktif`). */
function useTerlihat(ref, aktif) {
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

/**
 * Muncul saat terlihat di layar: naik dari `jarak` px (negatif = turun dari atas),
 * dan bila `kabur` dari keadaan blur (Figma "naik dari blur"); `skala` = ukuran awal (mis. 0.85).
 */
export function Muncul({
  as: Tag = 'div',
  jeda = 0,
  jarak = 32,
  kabur = false,
  skala,
  className,
  style,
  children,
  ...rest
}) {
  const ref = useRef(null);
  const [diam] = useState(kurangiGerak);
  const lihat = useTerlihat(ref, !diam) || diam;
  return (
    <Tag
      ref={ref}
      style={{
        transitionDelay: `${jeda}ms`,
        transform: lihat ? undefined : `translateY(${jarak}px)${skala ? ` scale(${skala})` : ''}`,
        filter: !lihat && kabur ? 'blur(12px)' : undefined,
        ...style,
      }}
      className={cn(
        'transition-[opacity,transform,filter] duration-1000 ease-[cubic-bezier(0.22,1,0.36,1)]',
        lihat ? 'opacity-100' : 'opacity-0',
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}

/** Angka yang dihitung naik dari 0 saat terlihat; teks non-angka ("–", "Rp") tampil apa adanya. */
export function Hitung({ teks }) {
  const ref = useRef(null);
  const [gerak] = useState(() => !kurangiGerak());
  const target = Number(String(teks).replace(',', '.'));
  const bisa = gerak && /\d/.test(teks) && Number.isFinite(target) && target > 0;
  const desimal = (String(teks).split(',')[1] ?? '').length;
  const [n, setN] = useState(0);
  const terlihat = useTerlihat(ref, bisa);
  useEffect(() => {
    if (!terlihat || !bisa) return;
    let raf;
    let awal;
    const jalan = (t) => {
      awal ??= t;
      const x = Math.min((t - awal) / 1400, 1);
      setN(target * (1 - (1 - x) ** 3));
      if (x < 1) raf = requestAnimationFrame(jalan);
    };
    raf = requestAnimationFrame(jalan);
    return () => cancelAnimationFrame(raf);
  }, [terlihat, bisa, target]);
  const tampil =
    bisa && n < target ? (desimal ? n.toFixed(desimal).replace('.', ',') : Math.round(n)) : teks;
  return <span ref={ref}>{tampil}</span>;
}

/**
 * Cahaya hijau di belakang bagian (Figma "Atmosphere": #059638, `kuat` = opacity puncak),
 * bergerak naik 120px selama bagian itu digulir (parallax). `lime` menambah semburat lime.
 */
export function Cahaya({ kuat = 0.45, lime = false, className }) {
  const ref = useRef(null);
  useProgresGulir(ref);
  const hijau = `radial-gradient(closest-side, rgba(5,150,56,${kuat}), rgba(5,150,56,${kuat * 0.35}) 55%, transparent)`;
  return (
    <div ref={ref} aria-hidden className="pointer-events-none absolute inset-0 -z-10">
      <div
        style={{
          transform: 'translateY(calc((0.5 - var(--p, 0.5)) * 240px))',
          backgroundImage: lime
            ? `radial-gradient(closest-side at 62% 82%, rgba(110,223,16,0.35), transparent 45%), ${hijau}`
            : hijau,
        }}
        className={cn(
          'absolute top-1/2 left-1/2 aspect-12/7 w-[min(1200px,130vw)] -translate-x-1/2 -translate-y-1/2 rounded-full',
          className,
        )}
      />
    </div>
  );
}

/** Kalimat yang menyala kata per kata (abu → terang) mengikuti guliran. */
export function TeksGulir({ as: Tag = 'p', teks, className }) {
  const ref = useRef(null);
  useProgresGulir(ref);
  const kata = teks.split(' ');
  return (
    <Tag ref={ref} className={className}>
      {kata.map((k, i) => (
        <span
          key={i}
          style={{
            opacity: `clamp(0.25, calc((var(--p, 1) * 2.4 - ${(i / kata.length).toFixed(3)}) * 5), 1)`,
          }}
          className="transition-opacity duration-150"
        >
          {k}{' '}
        </span>
      ))}
    </Tag>
  );
}
