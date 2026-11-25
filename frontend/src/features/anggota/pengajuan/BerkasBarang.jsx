import { useEffect, useRef, useState } from 'react';
import { FileText, ImageOff, Loader2, X } from 'lucide-react';
import { ambilBerkasPengajuan } from '@/api/pengajuan';

/**
 * Foto & dokumen barang di Detail Pengajuan (A09, FR-46). Modul: anggota · Penanggung jawab: Hafizh
 * Berkas diambil dengan token lalu ditampilkan lewat alamat blob lokal: tidak ada URL publik (BR-26).
 */

const kotak =
  'flex size-28 flex-col items-center justify-center gap-1 overflow-hidden rounded-xl bg-success/10 text-xs sm:size-36';

/** Satu foto: memuat sendiri, klik untuk memperbesar. */
function Foto({ kode, id, no, onPerbesar }) {
  const [url, setUrl] = useState(null);
  const [gagal, setGagal] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    let alamat;
    ambilBerkasPengajuan(kode, id, ctrl.signal).then(
      (blob) => {
        if (ctrl.signal.aborted) return;
        alamat = URL.createObjectURL(blob);
        setUrl(alamat);
      },
      () => !ctrl.signal.aborted && setGagal(true),
    );
    return () => {
      ctrl.abort();
      if (alamat) URL.revokeObjectURL(alamat);
    };
  }, [kode, id]);

  if (gagal) {
    return (
      <span className={kotak}>
        <ImageOff className="size-5 text-destructive" aria-hidden /> Foto {no} gagal dimuat
      </span>
    );
  }
  if (!url) {
    return (
      <span className={kotak}>
        <Loader2 className="size-5 animate-spin text-success" aria-label={`Memuat foto ${no}`} />
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={() => onPerbesar({ url, no })}
      aria-label={`Perbesar foto ${no}`}
      className={`${kotak} focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none`}
    >
      <img src={url} alt={`Foto barang ${no}`} className="size-full object-cover" />
    </button>
  );
}

/** Foto layar penuh; <dialog> bawaan browser mengurus Escape, fokus, dan posisi paling atas. */
function FotoBesar({ foto, onTutup }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onClose={onTutup}
      onClick={() => ref.current.close()}
      aria-label={`Foto barang ${foto.no} diperbesar`}
      className="m-auto bg-transparent p-0 backdrop:bg-black/80"
    >
      <img
        src={foto.url}
        alt={`Foto barang ${foto.no}`}
        className="max-h-[90dvh] max-w-[92vw] object-contain"
      />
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
 * @param {{ kode: string, foto: { id: number, mime: string }[], dokumen: { id: number, mime: string }[] }} props
 */
export function BerkasBarang({ kode, foto, dokumen }) {
  const [besar, setBesar] = useState(null);
  const [galat, setGalat] = useState(null);

  // Tab dibuka lebih dulu (sebelum menunggu server) supaya tidak diblokir pemblokir pop-up.
  const bukaDokumen = async (id) => {
    setGalat(null);
    const tab = window.open('', '_blank');
    if (!tab) return setGalat('Izinkan pop-up di browser untuk membuka dokumen.');
    try {
      const alamat = URL.createObjectURL(await ambilBerkasPengajuan(kode, id));
      tab.location.href = alamat;
      setTimeout(() => URL.revokeObjectURL(alamat), 60_000);
    } catch {
      tab.close();
      setGalat('Dokumen gagal dibuka. Coba lagi.');
    }
  };

  if (!foto.length && !dokumen.length) {
    return <p className="mt-3 text-sm text-muted-foreground">Tidak ada foto atau dokumen.</p>;
  }
  return (
    <>
      <div className="mt-3 flex flex-wrap gap-2">
        {foto.map((f, i) => (
          <Foto key={f.id} kode={kode} id={f.id} no={i + 1} onPerbesar={setBesar} />
        ))}
        {dokumen.map((d, i) => (
          <button
            key={d.id}
            type="button"
            onClick={() => bukaDokumen(d.id)}
            className={`${kotak} hover:bg-success/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none`}
          >
            <FileText className="size-5 text-success" aria-hidden />
            Dokumen{dokumen.length > 1 ? ` ${i + 1}` : ''}
          </button>
        ))}
      </div>
      {galat && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {galat}
        </p>
      )}
      {besar && <FotoBesar foto={besar} onTutup={() => setBesar(null)} />}
    </>
  );
}
