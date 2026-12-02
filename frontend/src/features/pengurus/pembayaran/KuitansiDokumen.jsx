import { forwardRef, useRef, useState } from 'react';
import { Printer } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import logo from '@/assets/logo-ksp-cempaka.png';
import { cn } from '@/lib/utils';
import { pill, warna } from '../verifikasi/gaya';
import { cetakElemen } from './kuitansi';

/**
 * Dokumen kuitansi (Figma "22 Kuitansi" → Dokumen): bayar bunga atau penebusan.
 * Penanggung jawab: Daniel.
 */

/** @param {{ isi: { judul: string, batal: boolean, atas: Array<[string, string, boolean?]>, bawah: Array<[string, string, boolean?]> } }} props */
export const KuitansiDokumen = forwardRef(function KuitansiDokumen({ isi }, ref) {
  const baris = ([label, nilai, tebal]) => (
    <div key={label} className="flex items-start gap-2">
      <dt className="flex-1 font-medium text-[#667085]">{label}</dt>
      <dd className={cn('text-right text-[#101828]', tebal ? 'font-semibold' : 'font-medium')}>
        {nilai}
      </dd>
    </div>
  );

  return (
    <article
      ref={ref}
      aria-label={isi.judul}
      className="w-full max-w-105 rounded-md bg-white px-6.5 py-5.5 text-xs leading-4 shadow-[0_8px_24px_rgba(0,0,0,0.1)]"
    >
      <p className="mb-2 text-[10px] font-bold tracking-wider text-[#b42318]">DATA CONTOH</p>
      <header className="flex items-center gap-2.5">
        <img src={logo} alt="" className="size-7 object-contain" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-[#101828]">KSP CEMPAKA CHARTA SEJAHTERA</p>
          <p className="font-medium text-[#667085]">{isi.judul}</p>
        </div>
        <p className={cn('font-semibold', isi.batal ? 'text-[#dc2626]' : 'text-[#059638]')}>
          {isi.batal ? 'DIBATALKAN' : 'LUNAS'}
        </p>
      </header>
      <div className="mt-2.5 h-0.5 bg-[#059638]" />
      <dl className="mt-2.5 space-y-2.5">
        {isi.atas.map(baris)}
        <div className="h-px bg-[#e4e7ec]" />
        {isi.bawah.map(baris)}
      </dl>
    </article>
  );
});

/** Kuitansi + tombol Cetak. */
export function PratinjauKuitansi({ isi }) {
  const ref = useRef(null);
  const [galat, setGalat] = useState('');
  return (
    <section
      aria-label="Pratinjau kuitansi"
      className="flex flex-1 flex-col items-center justify-center gap-3 rounded-3xl bg-[#e9edeb] px-3 py-4 sm:px-6"
    >
      <KuitansiDokumen ref={ref} isi={isi} />
      {galat && <Alert variant="error">{galat}</Alert>}
      <button
        type="button"
        onClick={() =>
          setGalat(
            cetakElemen(ref.current, isi.judul) ? '' : 'Izinkan pop-up untuk mencetak kuitansi.',
          )
        }
        className={cn(pill, warna.lime)}
      >
        <Printer className="size-4" aria-hidden /> Cetak
      </button>
    </section>
  );
}
