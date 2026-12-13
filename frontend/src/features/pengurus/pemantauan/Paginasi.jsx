import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import { jumlahHalaman, nomorHalaman, PER_HALAMAN, teksRentang } from './halaman';

const TOMBOL =
  'inline-flex size-11 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition';

/**
 * Pagination daftar prioritas: "Menampilkan 1–20 dari 493 gadai" + tombol halaman.
 * Di hp nomor halaman diganti teks "3 / 25" supaya tetap satu baris.
 * `satuan`, `label`, dan `perHalaman` bisa diganti untuk daftar lain (mis. anggota per segmen).
 * @param {{ halaman: number, jumlah: number, onGanti: (n: number) => void, satuan?: string,
 *   label?: string, perHalaman?: number }} props
 */
export function Paginasi({
  halaman,
  jumlah,
  onGanti,
  satuan = 'gadai',
  label = 'Halaman daftar prioritas',
  perHalaman = PER_HALAMAN,
}) {
  const total = jumlahHalaman(jumlah, perHalaman);
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-xs text-[#667085]">{teksRentang(halaman, jumlah, satuan, perHalaman)}</p>
      {total > 1 && (
        <nav
          aria-label={label}
          className="flex w-full items-center justify-between gap-1 sm:w-auto sm:justify-end"
        >
          <button
            type="button"
            onClick={() => onGanti(halaman - 1)}
            disabled={halaman <= 1}
            aria-label="Halaman sebelumnya"
            className={cn(TOMBOL, 'text-[#101828] hover:bg-[#f5f7f6] disabled:opacity-40')}
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <span className="px-2 text-xs font-semibold text-[#667085] sm:hidden">
            {halaman} / {total}
          </span>
          <span className="hidden items-center gap-1 sm:flex">
            {nomorHalaman(halaman, total).map((n, i) =>
              n === '…' ? (
                <span
                  key={`lewat-${i}`}
                  className="inline-flex w-6 justify-center text-xs text-[#667085]"
                  aria-hidden
                >
                  …
                </span>
              ) : (
                <button
                  key={n}
                  type="button"
                  onClick={() => onGanti(n)}
                  aria-label={`Halaman ${n}`}
                  aria-current={n === halaman ? 'page' : undefined}
                  className={cn(
                    TOMBOL,
                    n === halaman ? 'bg-[#0e2a1a] text-white' : 'text-[#667085] hover:bg-[#f5f7f6]',
                  )}
                >
                  {n}
                </button>
              ),
            )}
          </span>
          <button
            type="button"
            onClick={() => onGanti(halaman + 1)}
            disabled={halaman >= total}
            aria-label="Halaman berikutnya"
            className={cn(TOMBOL, 'text-[#101828] hover:bg-[#f5f7f6] disabled:opacity-40')}
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </nav>
      )}
    </div>
  );
}
