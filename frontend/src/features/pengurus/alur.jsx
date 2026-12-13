import { Link } from 'react-router-dom';
import { Check, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Gerigi, KembaliPonsel, Stepper, StripLangkah } from '@/features/anggota/Alur';
import { cn } from '@/lib/utils';
import { pill, warna } from './verifikasi/gaya';

/**
 * Potongan alur bertahap Pengurus (Figma S-03..S-32b "v-kode"): kepala alur dengan stepper,
 * kartu pilihan keputusan/alasan, kepala konfirmasi, dan nota hasil simpan.
 * Modul: pengurus · Penanggung jawab: Daniel (tampilan: Hafizh)
 */

const kelasKembali =
  'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-semibold text-[#101828] hover:bg-[#eceeed]';

/**
 * Pill "‹ Kembali" di kiri dan stepper di kanan. Di HP (Figma MS-03 dst.) diganti strip langkah
 * atau tombol kembali bulat di atas judul halaman; isi `kanan` tetap tampil.
 * @param {{ label: string, ke?: string, onKembali?: () => void, langkah?: string[], aktif?: number,
 *   kanan?: import('react').ReactNode }} props
 *   ke = tautan; onKembali = aksi (mis. mundur satu langkah). langkah kosong = tanpa stepper.
 *   kanan = isi kanan pengganti stepper (mis. tab Profil Anggota).
 */
export function KepalaAlur({ label, ke, onKembali, langkah, aktif, kanan }) {
  const isi = (
    <>
      <ChevronLeft className="size-4" aria-hidden /> {label}
    </>
  );
  const kembali = ke ?? onKembali;
  return (
    <>
      {langkah && !kanan ? (
        <StripLangkah langkah={langkah} aktif={aktif} kembali={kembali} />
      ) : (
        <KembaliPonsel kembali={kembali} />
      )}
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-3',
          !kanan && 'max-sm:hidden',
        )}
      >
        {ke ? (
          <Link to={ke} className={cn(kelasKembali, 'max-sm:hidden')}>
            {isi}
          </Link>
        ) : (
          <button type="button" onClick={onKembali} className={cn(kelasKembali, 'max-sm:hidden')}>
            {isi}
          </button>
        )}
        {kanan ?? (langkah && <Stepper langkah={langkah} aktif={aktif} />)}
      </div>
    </>
  );
}

/** Tombol lime "Lanjut ›" (CTA alur). */
export function TombolLanjut({ children = 'Lanjut', className, ...props }) {
  return (
    <button type="button" className={cn(pill, warna.lime, 'max-sm:h-12', className)} {...props}>
      {children} <ChevronRight className="size-4" aria-hidden />
    </button>
  );
}

/**
 * Dua kartu pilihan Terima / Tolak (Figma S-05, S-10, S-28).
 * @param {{ nilai: 'terima'|'tolak'|null, onPilih: (v: string) => void,
 *   terima: [string, string], tolak: [string, string] }} props [judul, keterangan]
 */
export function PilihKeputusan({ nilai, onPilih, terima, tolak }) {
  return (
    <div role="radiogroup" className="grid gap-3 sm:grid-cols-2">
      {[
        ['terima', terima, Check, 'border-[#059638] bg-[#e7f6ec]', 'text-[#059638]'],
        ['tolak', tolak, X, 'border-[#dc2626] bg-[#fdecec]', 'bg-[#fdecec] text-[#dc2626]'],
      ].map(([kunci, [judul, sub], Ikon, aktif, ikon]) => (
        <button
          key={kunci}
          type="button"
          role="radio"
          aria-checked={nilai === kunci}
          onClick={() => onPilih(kunci)}
          className={cn(
            'rounded-2xl border-[1.5px] p-4 text-left transition',
            nilai === kunci ? aktif : 'border-[#e4e7ec] bg-white hover:bg-[#f5f7f6]',
          )}
        >
          <span
            className={cn('flex size-9 items-center justify-center rounded-full', ikon)}
            aria-hidden
          >
            <Ikon className="size-4" />
          </span>
          <span className="mt-3 block font-semibold text-[#101828]">{judul}</span>
          <span className="mt-1 block text-xs text-[#667085]">{sub}</span>
        </button>
      ))}
    </div>
  );
}

/**
 * Daftar radio alasan penolakan (Figma S-05b, S-10b, S-28): terpilih = kotak merah.
 * @param {{ pilihan: string[], nilai: string, onPilih: (v: string) => void, children?: any }} props
 *   children tampil di bawah daftar (mis. kolom keterangan "Lainnya").
 */
export function PilihAlasan({ pilihan, nilai, onPilih, children }) {
  return (
    <div role="radiogroup" className="space-y-2.5">
      {pilihan.map((p) => (
        <button
          key={p}
          type="button"
          role="radio"
          aria-checked={nilai === p}
          onClick={() => onPilih(p)}
          className={cn(
            'flex min-h-12 w-full items-center gap-3 rounded-xl border px-3.5 text-left text-sm text-[#101828]',
            nilai === p
              ? 'border-[#dc2626] bg-[#fdecec]'
              : 'border-[#e4e7ec] bg-white hover:bg-[#f5f7f6]',
          )}
        >
          <span
            aria-hidden
            className={cn(
              'size-4 shrink-0 rounded-full border-[1.5px]',
              nilai === p ? 'border-[#dc2626] bg-[#dc2626]' : 'border-[#d0d5dd]',
            )}
          />
          {p}
        </button>
      ))}
      {children}
    </div>
  );
}

/**
 * Kepala kartu konfirmasi: ikon bulat, pertanyaan, satu kalimat.
 * @param {{ Ikon: any, bahaya?: boolean, judul: string, sub: string }} props
 */
export function KepalaKonfirmasi({ Ikon, bahaya, judul, sub }) {
  return (
    <div className="flex items-center gap-3.5">
      <span
        className={cn(
          'flex size-12 shrink-0 items-center justify-center rounded-full',
          bahaya ? 'bg-[#fdecec] text-[#dc2626]' : 'bg-[#e7f6ec] text-[#059638]',
        )}
      >
        <Ikon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0">
        <h2 className="font-heading text-xl font-bold wrap-break-word text-[#101828]">{judul}</h2>
        <p className="text-xs text-[#667085]">{sub}</p>
      </div>
    </div>
  );
}

/**
 * Kotak "Setelah ini" (hijau) atau versi merah untuk penolakan.
 * @param {{ butir: string[], bahaya?: boolean }} props
 */
export function SetelahIni({ butir, bahaya }) {
  return (
    <div className={cn('rounded-2xl p-4', bahaya ? 'bg-[#fdecec]' : 'bg-[#e7f6ec]')}>
      <p
        className={cn(
          'text-xs font-semibold tracking-[0.6px] uppercase',
          bahaya ? 'text-[#b42318]' : 'text-[#0b5d2a]',
        )}
      >
        Setelah ini
      </p>
      <ul className="mt-2 space-y-1.5 text-sm text-[#101828]">
        {butir.map((b) => (
          <li key={b} className="flex gap-2">
            <Check
              className={cn('mt-0.5 size-4 shrink-0', bahaya ? 'text-[#dc2626]' : 'text-[#059638]')}
              aria-hidden
            />
            {b}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Pop-up nota hasil simpan (Figma S-06, S-15, S-21, S-25): centang hijau, judul, chip, rincian
 * bergaris putus-putus, tepi bawah bergerigi, tombol di luar nota.
 * @param {{ judul: string, sub?: string, chip?: string, baris: [string, any, string?][],
 *   aksi: any }} props
 */
export function NotaHasil({ judul, sub, chip, baris, aksi }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#0e2a1a]/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-nota"
        className="w-full max-w-115"
      >
        <div className="rounded-t-3xl bg-white px-7 pt-7 pb-5 text-center">
          <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-[#e7f6ec] text-[#059638]">
            <Check className="size-7" strokeWidth={2.5} aria-hidden />
          </span>
          <h2 id="judul-nota" className="mt-4 font-heading text-xl font-bold text-[#101828]">
            {judul}
          </h2>
          {chip && (
            <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#e7f6ec] py-1 pr-3 pl-2.5 text-xs font-semibold text-[#059638]">
              <span className="size-1.5 rounded-full bg-current" aria-hidden />
              {chip}
            </span>
          )}
          {sub && <p className="mt-2 text-sm text-[#667085]">{sub}</p>}
          <dl className="mt-5 space-y-2.5 border-t-2 border-dashed border-[#e4e7ec] pt-5 text-left text-sm">
            {baris.map(([k, v, kelas]) => (
              <div key={k} className="flex justify-between gap-4">
                <dt className="shrink-0 text-[#667085]">{k}</dt>
                <dd className={cn('min-w-0 text-right wrap-break-word text-[#101828]', kelas)}>
                  {v}
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <Gerigi />
        <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">{aksi}</div>
      </div>
    </div>
  );
}
