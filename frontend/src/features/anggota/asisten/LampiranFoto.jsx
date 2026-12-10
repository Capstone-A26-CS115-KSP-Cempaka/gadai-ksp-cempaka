import { useRef, useState } from 'react';
import { Camera, CircleAlert, ImagePlus, Images, SwitchCamera } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { siapkanFoto } from './fotoAsisten';

/**
 * Lampiran foto untuk Asisten: pilih dari galeri, atau (ponsel) kamera belakang/depan.
 * Modul: anggota · Penanggung jawab: Hafizh
 */

const KAMERA = { environment: 'belakang', user: 'depan' };

/** Kartu minta izin sebelum kamera dibuka. */
function IzinKamera({ arah, onIzinkan, onTutup }) {
  return (
    <Modal judul="Izinkan akses kamera" ikon={Camera} onTutup={onTutup}>
      <p className="mt-2 text-sm text-muted-foreground">
        Asisten akan membuka kamera {KAMERA[arah]} untuk memotret barang Anda. Foto baru dikirim
        bersama pertanyaan saat Anda menekan Kirim, dan tidak disimpan.
      </p>
      <p className="mt-4 flex gap-2 rounded-xl bg-warning/10 p-3 text-left text-sm">
        <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
        Jangan memotret KTP atau dokumen pribadi lain.
      </p>
      <p className="mt-3 text-xs text-muted-foreground">
        Bila ponsel menanyakan izin kamera, pilih Izinkan.
      </p>
      <div className="mt-5 flex flex-col gap-2">
        <Button className="w-full rounded-full" onClick={onIzinkan}>
          Izinkan &amp; buka kamera
        </Button>
        <Button variant="ghost" className="w-full rounded-full" onClick={onTutup}>
          Nanti saja
        </Button>
      </div>
    </Modal>
  );
}

/**
 * Tombol lampiran. Laptop: langsung membuka pemilih berkas. Ponsel (layar sentuh): menu galeri,
 * kamera belakang, kamera depan; kamera didahului kartu izin (sekali per halaman).
 * Galeri boleh memilih beberapa foto, tetapi yang diambil hanya sampai `sisa` (batas per kirim).
 * @param {{ sisa: number, maks: number, disabled?: boolean, onPilih: (foto: Blob[]) => void,
 *   onGalat: (pesan: string) => void }} props
 */
export function PilihFoto({ sisa, maks, disabled, onPilih, onGalat }) {
  const input = useRef(null);
  const [menu, setMenu] = useState(false);
  const [minta, setMinta] = useState(null); // 'environment' | 'user' menunggu izin
  const [diizinkan, setDiizinkan] = useState(false);

  // Dipanggil langsung dari klik supaya peramban mau membuka pemilih/kamera.
  const buka = (arah) => {
    setMenu(false);
    setMinta(null);
    const el = input.current;
    if (arah) el.setAttribute('capture', arah);
    else el.removeAttribute('capture');
    el.click();
  };

  const kamera = (arah) => {
    if (diizinkan) return buka(arah);
    setMenu(false);
    setMinta(arah);
  };

  const pilih = (e) => {
    const berkas = [...(e.target.files ?? [])];
    e.target.value = ''; // berkas yang sama bisa dipilih lagi
    siapkanFoto(berkas, { sisa, maks, onPilih, onGalat });
  };

  const opsi = [
    [Images, 'Pilih dari galeri', null],
    [Camera, 'Kamera belakang', 'environment'],
    [SwitchCamera, 'Kamera depan', 'user'],
  ];

  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png"
        multiple
        hidden
        onChange={pilih}
      />
      <button
        type="button"
        aria-label="Lampirkan foto"
        aria-haspopup="menu"
        aria-expanded={menu}
        disabled={disabled}
        title={sisa < 1 ? `Maksimal ${maks} foto sekali kirim` : undefined}
        onClick={() => {
          // Tombol tetap bisa ditekan saat draf penuh supaya anggota tahu alasannya.
          if (sisa < 1)
            return onGalat(`Maksimal ${maks} foto sekali kirim. Hapus salah satu foto dulu.`);
          if (window.matchMedia?.('(pointer: coarse)').matches) setMenu((b) => !b);
          else buka(null);
        }}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
      >
        <ImagePlus className="size-5" aria-hidden />
      </button>
      {menu && (
        <>
          <div aria-hidden className="fixed inset-0 z-10" onClick={() => setMenu(false)} />
          <ul
            role="menu"
            onKeyDown={(e) => e.key === 'Escape' && setMenu(false)}
            className="absolute bottom-full left-0 z-20 mb-2 w-56 rounded-2xl border border-border bg-background p-1.5 shadow-lg"
          >
            {opsi.map(([Ikon, label, arah]) => (
              <li key={label} role="none">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => (arah ? kamera(arah) : buka(null))}
                  className="flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                >
                  <Ikon className="size-5 text-success" aria-hidden /> {label}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {minta && (
        <IzinKamera
          arah={minta}
          onIzinkan={() => {
            setDiizinkan(true);
            buka(minta);
          }}
          onTutup={() => setMinta(null)}
        />
      )}
    </>
  );
}
