import { useCallback, useState } from 'react';
import { FileText } from 'lucide-react';
import { ambilBerkasPengajuan } from '@/api/pengajuan';
import { Gambar } from '../Gambar';

/**
 * Foto & dokumen barang di Detail Pengajuan (A09, FR-46). Modul: anggota · Penanggung jawab: Hafizh
 * Berkas diambil dengan token lalu ditampilkan lewat alamat blob lokal: tidak ada URL publik (BR-26).
 */

const ukuran = 'size-28 sm:size-36';

/** Satu foto atau dokumen gambar. */
function GambarBarang({ kode, id, alt }) {
  const ambil = useCallback((signal) => ambilBerkasPengajuan(kode, id, signal), [kode, id]);
  return <Gambar ambil={ambil} alt={alt} className={ukuran} />;
}

/**
 * @param {{ kode: string, foto: { id: number, mime: string }[], dokumen: { id: number, mime: string }[] }} props
 */
export function BerkasBarang({ kode, foto, dokumen }) {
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
          <GambarBarang key={f.id} kode={kode} id={f.id} alt={`Foto barang ${i + 1}`} />
        ))}
        {dokumen.map((d, i) => {
          const nama = `Dokumen${dokumen.length > 1 ? ` ${i + 1}` : ''}`;
          return d.mime === 'application/pdf' ? (
            <button
              key={d.id}
              type="button"
              onClick={() => bukaDokumen(d.id)}
              className={`${ukuran} flex flex-col items-center justify-center gap-1 rounded-xl bg-success/10 text-xs hover:bg-success/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none`}
            >
              <FileText className="size-5 text-success" aria-hidden />
              {nama}
            </button>
          ) : (
            <GambarBarang key={d.id} kode={kode} id={d.id} alt={nama} />
          );
        })}
      </div>
      {galat && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {galat}
        </p>
      )}
    </>
  );
}
