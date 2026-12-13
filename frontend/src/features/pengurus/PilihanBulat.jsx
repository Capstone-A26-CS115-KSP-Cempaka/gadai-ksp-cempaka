import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

// Gaya bawaan tombol; Pemantauan menggantinya lewat `kelas` (setinggi bar tab).
const GAYA_BAWAAN = 'border border-border text-sm font-medium';
const FOKUS = 'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';

/**
 * Dropdown bulat (pengganti <select> bawaan peramban yang tampilannya berbeda-beda).
 * Daftar muncul dari tombol: memudar + membesar sedikit (200 ms), menutup lebih cepat (120 ms).
 * Keyboard: panah atas/bawah, Home/End, Enter memilih, Esc menutup; klik di luar juga menutup.
 * Saringan (bawaan): pilihan selain yang pertama ("Semua …") membuat tombol gelap.
 * Isian formulir: `saringan={false}` (tidak menggelap) + `penuh` (selebar kolom).
 * @param {{ label: string, value: string, onChange: (v: string) => void,
 *   pilihan: { nilai: string, label: string }[], kelas?: string, id?: string,
 *   penuh?: boolean, saringan?: boolean, disabled?: boolean, invalid?: boolean }} props
 */
export function PilihanBulat({
  label,
  value,
  onChange,
  pilihan,
  kelas = GAYA_BAWAAN,
  id,
  penuh = false,
  saringan = true,
  disabled = false,
  invalid = false,
}) {
  const [buka, setBuka] = useState(false);
  // Daftar rata kanan bila rata kiri terpotong tepi layar (tombol di kanan, layar HP).
  const [kanan, setKanan] = useState(false);
  const wadahRef = useRef(null);
  const tombolRef = useRef(null);
  const daftarRef = useRef(null);
  const idDaftar = useId();
  const terpilih = pilihan.find((p) => String(p.nilai) === String(value ?? '')) ?? pilihan[0];
  // Saringan aktif (bukan pilihan pertama "Semua …") = gelap seperti tab penanda yang aktif.
  const aktif = saringan && terpilih?.nilai !== pilihan[0]?.nilai;

  useLayoutEffect(() => {
    if (!buka) return;
    const wadah = wadahRef.current.getBoundingClientRect();
    const lebar = daftarRef.current.offsetWidth;
    setKanan(wadah.left + lebar > window.innerWidth - 16);
  }, [buka]);

  useEffect(() => {
    if (!buka) return undefined;
    const opsi = daftarRef.current?.querySelector('[aria-selected=true]');
    (opsi ?? daftarRef.current?.querySelector('[role=option]'))?.focus({ preventScroll: true });
    const klikLuar = (e) => !wadahRef.current?.contains(e.target) && setBuka(false);
    document.addEventListener('pointerdown', klikLuar);
    return () => document.removeEventListener('pointerdown', klikLuar);
  }, [buka]);

  const tutup = () => {
    setBuka(false);
    tombolRef.current?.focus();
  };
  const pilih = (nilai) => {
    if (String(nilai) !== String(value ?? '')) onChange(nilai);
    tutup();
  };

  const keyboardDaftar = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      tutup();
      return;
    }
    if (e.key === 'Tab') {
      setBuka(false);
      return;
    }
    const opsi = [...daftarRef.current.querySelectorAll('[role=option]')];
    const i = opsi.indexOf(document.activeElement);
    const ke = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: opsi.length - 1 }[e.key];
    if (ke == null) return;
    e.preventDefault();
    opsi[Math.min(Math.max(ke, 0), opsi.length - 1)]?.focus();
  };

  return (
    <div ref={wadahRef} className={cn('relative', penuh ? 'flex w-full' : 'inline-flex')}>
      <button
        ref={tombolRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-invalid={invalid || undefined}
        onClick={() => setBuka((b) => !b)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setBuka(true);
          } else if (e.key === 'Escape' && buka) {
            e.preventDefault();
            setBuka(false);
          }
        }}
        aria-haspopup="listbox"
        aria-expanded={buka}
        aria-controls={idDaftar}
        aria-label={`${label}: ${terpilih?.label ?? ''}`}
        className={cn(
          'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full bg-white pr-3.5 pl-4 whitespace-nowrap transition-[color,background-color,box-shadow] duration-150 hover:text-[#101828]',
          buka && 'text-[#101828] shadow-[0_0_0_1px_#e4e7ec]',
          FOKUS,
          kelas,
          penuh && 'w-full justify-between text-left',
          disabled && 'cursor-not-allowed opacity-60',
          invalid && 'border-destructive',
          aktif && 'bg-[#0e2a1a] text-white shadow-none hover:text-white',
        )}
      >
        <span className={cn(penuh && 'min-w-0 truncate')}>{terpilih?.label}</span>
        <ChevronDown
          className={cn(
            'ml-1 size-4 shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none',
            aktif ? 'text-white/70' : 'text-[#667085]',
            buka && 'rotate-180',
          )}
          aria-hidden
        />
      </button>

      {/* Selalu dirender supaya animasi tutup sempat berjalan; saat tertutup tidak bisa
          diklik maupun difokus (invisible). */}
      <div
        ref={daftarRef}
        id={idDaftar}
        role="listbox"
        aria-label={label}
        onKeyDown={keyboardDaftar}
        className={cn(
          'absolute top-full z-30 mt-2 w-max max-w-[calc(100vw-2rem)] min-w-full rounded-2xl border border-[#e4e7ec] bg-white p-1.5 shadow-[0_16px_32px_-12px_rgba(14,42,26,0.22)]',
          'motion-reduce:translate-y-0 motion-reduce:scale-100',
          kanan ? 'right-0 origin-top-right' : 'left-0 origin-top-left',
          // Buka: langsung terlihat (supaya bisa difokus), lalu memudar masuk. Tutup: tetap terlihat
          // sampai animasi selesai, baru disembunyikan (visibility ikut transisi).
          buka
            ? 'visible translate-y-0 scale-100 opacity-100 transition-[opacity,scale,translate] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)]'
            : 'pointer-events-none invisible -translate-y-1 scale-[0.97] opacity-0 transition-[opacity,scale,translate,visibility] duration-120 ease-in',
        )}
      >
        <div className="max-h-72 overflow-y-auto">
          {pilihan.map((p) => {
            const aktif = p.nilai === terpilih?.nilai;
            return (
              <button
                key={p.nilai || 'semua'}
                type="button"
                role="option"
                tabIndex={-1}
                aria-selected={aktif}
                onClick={() => pilih(p.nilai)}
                className={cn(
                  'flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-xl pr-2.5 pl-3 text-left text-sm text-[#101828] transition-colors duration-100',
                  !penuh && 'whitespace-nowrap',
                  aktif
                    ? 'bg-[#99FF00] font-semibold text-secondary'
                    : 'hover:bg-[#f5f7f6] focus-visible:bg-[#f5f7f6]',
                  'focus-visible:outline-none',
                )}
              >
                {p.label}
                <Check
                  className={cn('ml-auto size-4 shrink-0 pl-0.5', !aktif && 'invisible')}
                  aria-hidden
                />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
