import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Loader2 } from 'lucide-react';
import { ambilEskalasi, tandaiDitindaklanjuti } from '@/api/eskalasi';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import { kartu, pill, warna } from '../verifikasi/gaya';

/**
 * Keluhan anggota dari asisten yang perlu ditindaklanjuti pengurus (FR-29).
 * Modul: pengurus · Penanggung jawab: Hafizh
 */

const TAB = [
  ['baru', 'Baru'],
  ['ditindaklanjuti', 'Ditindaklanjuti'],
];

function Keluhan({ e, onSelesai }) {
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');

  async function tandai() {
    setProses(true);
    setGalat('');
    try {
      await tandaiDitindaklanjuti(e.id);
      onSelesai(`Keluhan ${e.anggota.nama} ditandai ditindaklanjuti.`);
    } catch (err) {
      setGalat(err.message);
      setProses(false);
    }
  }

  return (
    <li className={cn(kartu, 'space-y-3')}>
      <div>
        <p className="font-semibold wrap-break-word text-[#101828]">{e.ringkasan}</p>
        <p className="mt-1 text-xs text-[#667085]">
          {e.anggota.nama} · {e.anggota.kode_anggota ?? '-'} · {formatTanggalJam(e.dibuat_pada)}
        </p>
      </div>
      <details className="rounded-2xl bg-[#f5f7f6] px-3 text-sm">
        <summary className="flex min-h-11 cursor-pointer items-center text-xs font-semibold text-[#101828]">
          Lihat percakapan
        </summary>
        <dl className="space-y-2 pb-3">
          {[
            ['Anggota', e.pertanyaan],
            ['Asisten', e.jawaban],
          ].map(([siapa, isi]) => (
            <div key={siapa}>
              <dt className="text-xs font-semibold text-[#667085]">{siapa}</dt>
              <dd className="wrap-break-word whitespace-pre-line text-[#101828]">{isi}</dd>
            </div>
          ))}
        </dl>
      </details>
      {galat && <Alert variant="error">{galat}</Alert>}
      {e.status === 'baru' ? (
        <button
          type="button"
          onClick={tandai}
          disabled={proses}
          className={cn(pill, warna.lime, 'w-full px-4 sm:w-auto')}
        >
          {proses ? (
            <Loader2 className="size-4 animate-spin" aria-hidden />
          ) : (
            <Check className="size-4" aria-hidden />
          )}
          Tandai ditindaklanjuti
        </button>
      ) : (
        <p className="text-xs font-semibold text-[#067647]">
          Ditindaklanjuti {e.ditangani_oleh} · {formatTanggalJam(e.ditangani_pada)}
        </p>
      )}
    </li>
  );
}

export function EskalasiPage() {
  useJudul('Eskalasi', 'Keluhan anggota dari asisten');
  const [params, setParams] = useSearchParams();
  const status = params.get('status') === 'ditindaklanjuti' ? 'ditindaklanjuti' : 'baru';
  // Hasil ditandai statusnya supaya daftar tab lama tidak tampil saat tab berganti.
  const [hasil, setHasil] = useState(null); // { status, d } | { status, galat }
  const [pesan, setPesan] = useState('');

  const muat = useCallback(() => {
    ambilEskalasi(status).then(
      (d) => setHasil({ status, d }),
      (err) => setHasil({ status, galat: err.message }),
    );
  }, [status]);
  useEffect(muat, [muat]);
  const kini = hasil?.status === status ? hasil : null;

  return (
    <div className="space-y-4">
      <p className="text-xs font-bold tracking-wider text-[#b42318]">DATA CONTOH</p>
      <div role="tablist" className="flex gap-1 rounded-full bg-white p-1 sm:w-fit">
        {TAB.map(([nilai, label]) => (
          <button
            key={nilai}
            role="tab"
            aria-selected={status === nilai}
            onClick={() => {
              setPesan('');
              setParams(nilai === 'baru' ? {} : { status: nilai });
            }}
            className={cn(
              'min-h-11 flex-1 rounded-full px-4 text-sm font-semibold whitespace-nowrap',
              status === nilai ? warna.gelap : 'text-[#667085]',
            )}
          >
            {label}
          </button>
        ))}
      </div>

      {pesan && <Alert variant="success">{pesan}</Alert>}
      {kini?.galat && <Alert variant="error">{kini.galat}</Alert>}
      {!kini && (
        <Loader2 className="mx-auto size-6 animate-spin text-[#667085]" aria-label="Memuat" />
      )}
      {kini?.d?.length === 0 && (
        <p className={cn(kartu, 'text-center text-sm text-[#667085]')}>
          {status === 'baru' ? 'Tidak ada keluhan baru.' : 'Belum ada keluhan ditindaklanjuti.'}
        </p>
      )}
      <ul className="grid grid-cols-1 gap-3">
        {kini?.d?.map((e) => (
          <Keluhan
            key={e.id}
            e={e}
            onSelesai={(teks) => {
              setPesan(teks);
              muat();
            }}
          />
        ))}
      </ul>
    </div>
  );
}
