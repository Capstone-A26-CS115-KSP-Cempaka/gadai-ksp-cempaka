import { X } from 'lucide-react';

/**
 * Jendela modal sederhana sesuai pola "A Modal — …" di Figma (lebar 440 px).
 * @param {{ judul: string, ikon?: any, onTutup?: () => void, children: any }} props
 *   `onTutup` kosong = modal tanpa tombol tutup (pengguna harus memilih aksi di dalamnya).
 */
export function Modal({ judul, ikon: Ikon, onTutup, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-modal"
        className="relative w-full max-w-110 rounded-2xl bg-background p-6 text-center"
      >
        {onTutup && (
          <button
            type="button"
            onClick={onTutup}
            aria-label="Tutup"
            className="absolute top-3 right-3 inline-flex size-11 items-center justify-center rounded-full hover:bg-muted"
          >
            <X className="size-4" />
          </button>
        )}
        {Ikon && (
          <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-primary/30 text-secondary">
            <Ikon className="size-7" aria-hidden />
          </span>
        )}
        <h2 id="judul-modal" className="mt-3 text-xl font-bold">
          {judul}
        </h2>
        {children}
      </div>
    </div>
  );
}
