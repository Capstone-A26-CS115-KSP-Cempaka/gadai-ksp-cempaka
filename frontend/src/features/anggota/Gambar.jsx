import { useCallback, useEffect, useRef, useState } from 'react';
import { ImageOff, Loader2, X } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Gambar kecil yang bisa diklik untuk diperbesar, dipakai di semua tempat unggah anggota.
 * Modul: anggota · Penanggung jawab: Hafizh
 * Isinya ditampilkan lewat alamat blob lokal: tidak ada URL publik (BR-26).
 */

/** Gambar layar penuh; <dialog> bawaan browser mengurus Escape, fokus, dan posisi paling atas. */
function GambarBesar({ url, alt, onTutup }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onClose={onTutup}
      onClick={() => ref.current.close()}
      aria-label={`${alt} diperbesar`}
      className="m-auto bg-transparent p-0 backdrop:bg-black/80"
    >
      <img src={url} alt={alt} className="max-h-[90dvh] max-w-[92vw] object-contain" />
      <button
        type="button"
        aria-label="Tutup"
        className="absolute top-2 right-2 inline-flex size-11 items-center justify-center rounded-full bg-white"
      >
        <X className="size-4" aria-hidden />
      </button>
    </dialog>
  );
}

/**
 * @param {{ ambil: (signal: AbortSignal) => Promise<Blob>, alt: string, className?: string, pas?: boolean }} props
 *   `ambil` harus stabil (useCallback). `pas` menampilkan gambar utuh, bukan dipotong memenuhi kotak.
 */
export function Gambar({ ambil, alt, className, pas = false }) {
  const [hasil, setHasil] = useState(null); // { ambil, url } | { ambil, gagal }
  const [besar, setBesar] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    let url;
    ambil(ctrl.signal).then(
      (blob) => {
        if (ctrl.signal.aborted) return;
        url = URL.createObjectURL(blob);
        setHasil({ ambil, url });
      },
      () => !ctrl.signal.aborted && setHasil({ ambil, gagal: true }),
    );
    return () => {
      ctrl.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [ambil]);

  // Hasil gambar sebelumnya diabaikan sampai gambar yang baru selesai dimuat.
  const { url, gagal } = hasil?.ambil === ambil ? hasil : {};
  const kotak = cn(
    'flex flex-col items-center justify-center gap-1 overflow-hidden rounded-xl bg-success/10 text-center text-xs',
    className,
  );
  if (gagal) {
    return (
      <span className={kotak}>
        <ImageOff className="size-5 text-destructive" aria-hidden /> {alt} gagal dimuat
      </span>
    );
  }
  if (!url) {
    return (
      <span className={kotak}>
        <Loader2 className="size-5 animate-spin text-success" aria-label={`Memuat ${alt}`} />
      </span>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setBesar(true)}
        aria-label={`Perbesar ${alt}`}
        className={cn(
          kotak,
          'cursor-zoom-in focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        )}
      >
        <img
          src={url}
          alt={alt}
          onError={() => setHasil({ ambil, gagal: true })}
          className={cn('size-full', pas ? 'object-contain' : 'object-cover')}
        />
      </button>
      {besar && <GambarBesar url={url} alt={alt} onTutup={() => setBesar(false)} />}
    </>
  );
}

/**
 * Pratinjau berkas yang baru dipilih dan belum dikirim.
 * @param {{ berkas: File, alt: string, className?: string, pas?: boolean }} props
 */
export function GambarBerkas({ berkas, ...props }) {
  const ambil = useCallback(async () => berkas, [berkas]);
  return <Gambar ambil={ambil} {...props} />;
}
