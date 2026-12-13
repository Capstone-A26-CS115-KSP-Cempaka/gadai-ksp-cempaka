import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

/** Huruf tebal untuk nama tombol/menu di dalam langkah panduan. */
export const B = ({ children }) => <strong className="font-semibold">{children}</strong>;

function Item({ item: { ikon: Ikon, judul, sub, ke, langkah }, id, buka, onTekan }) {
  const isi = id;
  return (
    <li className="rounded-2xl bg-muted">
      <h3>
        <button
          type="button"
          aria-expanded={buka}
          aria-controls={isi}
          onClick={onTekan}
          className="flex min-h-14 w-full items-center gap-3 rounded-2xl p-3 text-left hover:bg-[#eceeed] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-[#16a34a]">
            <Ikon className="size-4" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-[#101828]">{judul}</span>
            <span className="block text-xs text-muted-foreground">{sub}</span>
          </span>
          <ChevronDown
            className={cn(
              'size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
              buka && 'rotate-180',
            )}
            aria-hidden
          />
        </button>
      </h3>
      {/* grid 0fr → 1fr: tinggi isi beranimasi tanpa diukur; inert = tidak bisa difokus saat tertutup. */}
      <div
        id={isi}
        inert={buka ? undefined : ''}
        className={cn(
          'grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none',
          buka ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
        )}
      >
        <div className="overflow-hidden">
          <ol className="space-y-2.5 px-3 pt-1 pb-3 text-sm text-[#101828]">
            {langkah.map((l, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10 text-xs font-bold text-success">
                  {i + 1}
                </span>
                <span className="min-w-0 pt-0.5 wrap-break-word">{l}</span>
              </li>
            ))}
          </ol>
          <Link
            to={ke[0]}
            className="mx-3 mb-3 inline-flex min-h-11 items-center gap-1 rounded-full bg-white px-4 text-sm font-semibold text-success hover:bg-white/70"
          >
            {ke[1]} <ChevronRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
    </li>
  );
}

/**
 * Panduan penggunaan berbentuk dropdown (pola sama dengan FAQ Profil Anggota): satu terbuka
 * sekaligus, isinya langkah bernomor + tombol ke halaman terkait. Dipakai Akun Pengurus & Pemilik.
 * @param {{ panduan: { ikon: any, judul: string, sub: string, ke: [string, string],
 *   langkah: import('react').ReactNode[] }[], awalan: string }} props
 */
export function DaftarPanduan({ panduan, awalan }) {
  const [buka, setBuka] = useState(null);
  return (
    <ul className="space-y-2">
      {panduan.map((item, i) => (
        <Item
          key={item.judul}
          item={item}
          id={`${awalan}-${i}`}
          buka={buka === i}
          onTekan={() => setBuka(buka === i ? null : i)}
        />
      ))}
    </ul>
  );
}
