import { useEffect, useState } from 'react';
import { IdCard, Loader2, Maximize2, RotateCw, X } from 'lucide-react';
import { api } from '@/api/axios';
import { cn } from '@/lib/utils';
import { pill, warna } from './gaya';

/**
 * Foto KTP dari endpoint berkas privat (GET /berkas/:id, khusus pengurus).
 * Diambil dengan token lalu ditampilkan sebagai blob URL lokal: tidak ada URL publik (BR-26).
 */
/** @param {{ berkasId: number, label?: string, kosong?: string }} props label mis. 'Foto bukti transfer' */
export function FotoKtp({
  berkasId,
  label = 'Foto KTP',
  kosong = 'Foto KTP tidak ada pada pendaftaran ini.',
}) {
  const [url, setUrl] = useState(null);
  const [galat, setGalat] = useState('');
  const [putar, setPutar] = useState(0);
  const [besar, setBesar] = useState(false);

  useEffect(() => {
    if (!berkasId) return;
    let objek;
    let batal = false;
    api.get(`/berkas/${berkasId}`, { responseType: 'blob' }).then(
      ({ data }) => {
        if (batal) return;
        objek = URL.createObjectURL(data);
        setUrl(objek);
      },
      (e) => !batal && setGalat(e.message),
    );
    return () => {
      batal = true;
      if (objek) URL.revokeObjectURL(objek);
    };
  }, [berkasId]);

  useEffect(() => {
    if (!besar) return;
    const tutup = (e) => e.key === 'Escape' && setBesar(false);
    window.addEventListener('keydown', tutup);
    return () => window.removeEventListener('keydown', tutup);
  }, [besar]);

  if (!url) {
    return (
      <div className="flex h-[170px] flex-col items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#d1e5f7] to-[#e5f5eb] text-center">
        {berkasId && !galat ? (
          <Loader2
            className="size-6 animate-spin text-[#2563eb]"
            aria-label={`Memuat ${label.toLowerCase()}`}
          />
        ) : (
          <>
            <IdCard className="size-10 text-[#2563eb]" aria-hidden />
            <p className="text-xs font-semibold text-[#101828]">{label}</p>
            <p className="px-4 text-xs text-[#dc2626]">{galat || kosong}</p>
          </>
        )}
      </div>
    );
  }

  const gambar = (kelas) => (
    <img
      src={url}
      alt={label}
      style={{ transform: `rotate(${putar}deg)` }}
      className={cn('object-contain transition-transform', kelas)}
    />
  );

  return (
    <div className="space-y-2">
      <div className="flex h-[200px] items-center justify-center overflow-hidden rounded-2xl bg-[#f5f7f6]">
        {gambar('max-h-full max-w-full')}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => setBesar(true)} className={cn(pill, warna.soft, 'px-3')}>
          <Maximize2 className="size-4" aria-hidden /> Perbesar
        </button>
        <button
          onClick={() => setPutar((p) => (p + 90) % 360)}
          className={cn(pill, warna.soft, 'px-3')}
        >
          <RotateCw className="size-4" aria-hidden /> Putar
        </button>
      </div>

      {besar && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${label} diperbesar`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setBesar(false)}
        >
          <button
            onClick={() => setBesar(false)}
            aria-label="Tutup"
            className="absolute top-4 right-4 flex size-11 items-center justify-center rounded-full bg-white"
          >
            <X className="size-4" />
          </button>
          {gambar('max-h-full max-w-full')}
        </div>
      )}
    </div>
  );
}
