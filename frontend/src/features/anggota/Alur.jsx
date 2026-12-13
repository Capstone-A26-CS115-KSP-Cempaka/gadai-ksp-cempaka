import { forwardRef } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Check, ChevronLeft } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Hero, Spot } from './Ilustrasi';
import { useSlotAtas } from './useJudul';

/**
 * Potongan alur bertahap anggota (Figma SA-01..05, SA-20..24, SA-40..44, SA-52..53):
 * stepper, kartu konfirmasi, dan nota terkirim.
 * Modul: anggota · Penanggung jawab: Hafizh
 */

/**
 * Stepper pil: langkah selesai bercentang hijau, langkah aktif pil gelap. Di HP hanya label aktif yang tampil.
 * @param {{ langkah: string[], aktif: number }} props aktif dimulai dari 1
 */
export function Stepper({ langkah, aktif }) {
  return (
    <ol
      aria-label={`Langkah ${aktif} dari ${langkah.length}`}
      className="flex w-fit max-w-full items-center gap-1.5 rounded-full border border-border bg-background p-1 sm:gap-2"
    >
      {langkah.map((label, i) => {
        const n = i + 1;
        const selesai = n < aktif;
        const kini = n === aktif;
        return (
          <li key={label} className="flex items-center gap-1.5 sm:gap-2">
            {i > 0 && (
              <span
                aria-hidden
                className={cn('h-0.5 w-3 sm:w-6', n <= aktif ? 'bg-success' : 'bg-border')}
              />
            )}
            <span
              aria-current={kini ? 'step' : undefined}
              className={cn(
                'flex items-center gap-2 rounded-full py-1 text-sm',
                kini ? 'bg-secondary pr-4 pl-1 font-semibold text-white' : 'px-1',
              )}
            >
              <span
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                  selesai && 'bg-success text-white',
                  kini && 'bg-primary text-secondary',
                  !selesai && !kini && 'border border-border text-muted-foreground',
                )}
              >
                {selesai ? <Check className="size-4" strokeWidth={3} aria-hidden /> : n}
              </span>
              <span
                className={cn(
                  !kini && 'hidden lg:inline',
                  !selesai && !kini && 'text-muted-foreground',
                )}
              >
                {label}
                {selesai && <span className="sr-only"> (selesai)</span>}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Tombol kembali bulat 40 px (Figma mobile "Btn Kembali ikon").
 * @param {{ kembali: import('react-router-dom').To | (() => void), label?: string }} props
 *   kembali: tujuan tautan (teks atau objek lokasi) atau fungsi klik
 */
export function TombolKembaliBulat({ kembali, label = 'Kembali' }) {
  const kelas =
    'inline-flex size-10 shrink-0 items-center justify-center rounded-[20px] border border-border bg-background hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';
  const ikon = <ChevronLeft className="size-4.5" aria-hidden />;
  return typeof kembali !== 'function' ? (
    <Link to={kembali} aria-label={label} className={kelas}>
      {ikon}
    </Link>
  ) : (
    <button type="button" onClick={kembali} aria-label={label} className={kelas}>
      {ikon}
    </button>
  );
}

/**
 * Kepala alur versi HP (Figma "Kepala ringkas"): tombol kembali bulat + "Langkah n dari m" + garis progres.
 * Hanya tampil di bawah 640 px; di layar lebar tetap Stepper pil. Di AnggotaLayout dipindah ke atas judul.
 * @param {{ langkah: string[], aktif: number, kembali?: string | (() => void) }} props
 */
export function StripLangkah({ langkah, aktif, kembali }) {
  const slot = useSlotAtas();
  const isi = (
    <div className="flex items-center gap-3 sm:hidden">
      {kembali && <TombolKembaliBulat kembali={kembali} />}
      <div className="min-w-0 flex-1 space-y-1.5">
        <p className="text-xs font-semibold">
          Langkah {aktif} dari {langkah.length}: {langkah[aktif - 1]}
        </p>
        <div className="flex gap-1" aria-hidden>
          {langkah.map((l, i) => (
            <span
              key={l}
              className={cn('h-1 flex-1 rounded-xs', i < aktif ? 'bg-[#0b5d2a]' : 'bg-border')}
            />
          ))}
        </div>
      </div>
    </div>
  );
  return slot ? createPortal(isi, slot) : isi;
}

/**
 * Tombol kembali bulat di atas judul HP (halaman detail). Di layar lebar tidak tampil.
 * @param {{ kembali: string | (() => void), label?: string }} props
 */
export function KembaliPonsel(props) {
  const slot = useSlotAtas();
  const isi = (
    <div className="sm:hidden">
      <TombolKembaliBulat {...props} />
    </div>
  );
  return slot ? createPortal(isi, slot) : isi;
}

/**
 * Kepala kartu konfirmasi: Spot 56 px, pertanyaan, dan satu kalimat.
 * @param {{ spot: string, judul: string, sub: string }} props
 */
export function KepalaKonfirmasi({ spot, judul, sub }) {
  return (
    <div className="flex items-center gap-4">
      <Spot nama={spot} besar />
      <div className="min-w-0">
        <h2 className="text-lg leading-6 font-bold wrap-break-word sm:text-xl sm:leading-7">
          {judul}
        </h2>
        <p className="text-xs text-muted-foreground">{sub}</p>
      </div>
    </div>
  );
}

/**
 * Ringkasan isian sebelum dikirim: label kiri, nilai kanan.
 * @param {{ baris: [string, any, string?][] }} props [label, nilai, kelas nilai]
 */
export function Ringkasan({ baris }) {
  return (
    <dl className="space-y-2 rounded-2xl bg-muted p-4 text-sm">
      {baris.map(([k, v, kelas]) => (
        <div key={k} className="flex justify-between gap-4">
          <dt className="shrink-0 text-muted-foreground">{k}</dt>
          <dd className={cn('min-w-0 text-right wrap-break-word', kelas)}>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Kotak centang persetujuan bergaris hijau.
 * @param {{ galat?: string, children: any } & object} props sisanya diteruskan ke <input> (mis. register())
 */
export const KotakSetuju = forwardRef(function KotakSetuju({ galat, children, ...input }, ref) {
  return (
    <div className="space-y-1.5">
      <label
        className={cn(
          'flex cursor-pointer items-start gap-3 rounded-2xl border bg-[#e7f6ec] p-4 text-sm',
          galat ? 'border-destructive' : 'border-success',
        )}
      >
        <input
          type="checkbox"
          className="mt-0.5 size-5 shrink-0 accent-success"
          aria-invalid={!!galat || undefined}
          ref={ref}
          {...input}
        />
        <span>{children}</span>
      </label>
      {galat && <p className="text-sm text-destructive">{galat}</p>}
    </div>
  );
});

/**
 * Kotak "Setelah ini": apa yang terjadi sesudah anggota mengirim.
 * @param {{ butir: string[] }} props
 */
export function SetelahIni({ butir }) {
  return (
    <div className="rounded-2xl bg-[#e7f6ec] p-4">
      <p className="text-xs font-semibold tracking-[0.6px] text-[#0b5d2a] uppercase">Setelah ini</p>
      <ul className="mt-2 space-y-1.5 text-sm">
        {butir.map((b) => (
          <li key={b} className="flex gap-2">
            <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
            {b}
          </li>
        ))}
      </ul>
    </div>
  );
}

// Tepi bawah bergerigi seperti struk (Figma Tepi nota): pita 3/4 px lalu gerigi; HP 16×11, web 20×14.
function PolaGerigi({ id, lebar, tinggi, pita, className }) {
  return (
    <svg aria-hidden className={cn('w-full', className)} height={tinggi}>
      <defs>
        <pattern id={id} width={lebar} height={tinggi} patternUnits="userSpaceOnUse">
          <path
            d={`M0 0H${lebar}V${pita}L${lebar / 2} ${tinggi}L0 ${pita}Z`}
            fill="var(--color-background)"
          />
        </pattern>
      </defs>
      <rect width="100%" height={tinggi} fill={`url(#${id})`} />
    </svg>
  );
}

export function Gerigi() {
  return (
    <>
      <PolaGerigi id="gerigi-nota-hp" lebar={16} tinggi={11} pita={3} className="block sm:hidden" />
      <PolaGerigi
        id="gerigi-nota-web"
        lebar={20}
        tinggi={14}
        pita={4}
        className="hidden sm:block"
      />
    </>
  );
}

// Pemisah nota (Figma Pemisah): garis putus-putus 1,5 px dengan lubang setengah lingkaran
// tembus pandang di kedua sisi, jadi warna lubang selalu sama dengan latar di belakang nota.
const latarBerlubang = {
  background:
    'radial-gradient(circle at left, transparent 12px, var(--color-background) 12.5px) left / 51% 100% no-repeat,' +
    'radial-gradient(circle at right, transparent 12px, var(--color-background) 12.5px) right / 51% 100% no-repeat',
};

function PemisahNota() {
  return (
    <div aria-hidden className="flex h-6 items-center px-5" style={latarBerlubang}>
      <div className="w-full border-t-[1.5px] border-dashed border-border" />
    </div>
  );
}

/**
 * Nota pop-up setelah berhasil mengirim (pendaftaran, pengajuan, bukti bayar, pesan ke pengurus).
 * Hero M di atas, rincian di antara garis putus-putus, tepi bawah bergerigi, tombol di luar nota.
 * Ukuran ikut Figma SA-53 (web 460 px) dan MSA-53 (HP 350 px, tepi 20 px).
 * @param {{ hero: string, judul: string, sub: string, baris: [string, any, string?][],
 *   catatan?: string, aksi: any, children?: any }} props aksi: tombol utama (sudah jadi);
 *   children: isi tambahan di bawah rincian (mis. linimasa, alasan tolak)
 */
export function Nota({ hero, judul, sub, baris, catatan, aksi, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#0e2a1a]/45 p-5">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-nota"
        className="w-full max-w-115"
      >
        <div className="rounded-t-3xl bg-background px-7 pt-7 pb-4 text-center">
          <Hero nama={hero} ukuran="M" />
          <h2 id="judul-nota" className="mt-2.5 text-lg font-bold sm:text-xl">
            {judul}
          </h2>
          <p className="mt-2.5 text-sm text-muted-foreground">{sub}</p>
        </div>
        <PemisahNota />
        <div className={cn('bg-background px-7 pt-2 text-left text-sm', catatan ? 'pb-5' : 'pb-4')}>
          <dl className="space-y-2.5">
            {baris.map(([k, v, kelas]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="shrink-0 text-muted-foreground">{k}</dt>
                <dd className={cn('min-w-0 text-right font-medium wrap-break-word', kelas)}>{v}</dd>
              </div>
            ))}
          </dl>
          {children}
        </div>
        {catatan && (
          <>
            <PemisahNota />
            <p className="bg-background px-7 pt-1 pb-4.5 text-center text-xs font-medium text-muted-foreground">
              {catatan}
            </p>
          </>
        )}
        <Gerigi />
        <div className="mt-5">{aksi}</div>
      </div>
    </div>
  );
}

/** Tambahan kelas baris tab di HP (Figma: kotak putih 16 px selebar layar, tanpa scrollbar). */
export const kelasBarTabPonsel =
  'max-sm:w-full max-sm:rounded-2xl max-sm:px-3 max-sm:py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden';
/** Tambahan kelas tombol tab di HP (Figma: tinggi 40, teks 12 tebal). */
export const kelasTabPonsel = 'max-sm:min-h-10 max-sm:px-2.5 max-sm:text-xs max-sm:font-semibold';

/** Kelas tombol lime besar (aksi utama alur). */
export const kelasUtama =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground hover:brightness-95 disabled:pointer-events-none disabled:opacity-60';
/** Kelas tombol abu (Kembali, Kembali periksa). */
export const kelasAbu =
  'inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-muted px-6 text-sm font-semibold hover:bg-border';
