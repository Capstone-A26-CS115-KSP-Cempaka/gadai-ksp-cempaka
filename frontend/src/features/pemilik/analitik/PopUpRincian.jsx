import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Filter, RefreshCw, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Paginasi } from '@/features/pengurus/pemantauan/Paginasi';
import { PER_HALAMAN } from '@/features/pengurus/pemantauan/halaman';
import { Pilihan, PilihTab } from './KartuAnalitik';
import { angka } from './format';
import { RINCIAN } from './rincian';
import { rekomendasi } from './rekomendasi.js';
import { useRincian } from './useAnalitik';

/**
 * Pop-up drill-down dua panel (Figma 727:1519): kiri grafik yang sama dengan kartu (komponen
 * grafik dipakai ulang), kanan tab Rincian dan Rekomendasi. Klik batang = filter: hanya isi panel
 * kanan yang berubah (angka tab, kotak, tabel, paginasi, rekomendasi); grafik kiri dan tata letak
 * tetap. Klik batang yang sama, X di chip, atau "Tampilkan semua" melepas filter. Ganti filter
 * atau pilihan tampilan → halaman 1. Halaman dipotong di backend (20 baris).
 * Modul: pemilik/analitik · Penanggung jawab: Dennis
 * @param {{ judul: string, subjudul?: string, bagian: string, d: object, tampilan?: string,
 *   pilihan?: object, filterAwal?: string|null, grafik: (d, sorot) => any, onTutup: () => void }} props
 */
export function PopUpRincian({
  judul,
  subjudul,
  bagian,
  d,
  tampilan,
  pilihan,
  filterAwal = null,
  grafik,
  onTutup,
}) {
  const conf = RINCIAN[bagian];
  const [filter, setFilter] = useState(filterAwal);
  const [tab, setTab] = useState('rincian');
  const [halaman, setHalaman] = useState(1);
  const tutup = useRef(null);
  const daftar = useRef(null);
  const onTutupRef = useRef(onTutup);
  useEffect(() => {
    onTutupRef.current = onTutup;
  });

  const hasil = useRincian(bagian, {
    bulan_akhir: d.periode.sampai,
    jumlah_bulan: jumlahBulan(d.periode.dari, d.periode.sampai),
    tampilan,
    filter: filter ?? undefined,
    halaman,
  });
  const r = hasil.data;
  const rek = rekomendasi(bagian, d, { tampilan, filter });

  const ubahFilter = (f) => {
    setFilter(f);
    setHalaman(1);
  };
  const ubahHalaman = (n) => {
    setHalaman(n);
    daftar.current?.scrollTo({ top: 0 });
  };

  // Esc menutup; gulir halaman di belakang dikunci; fokus kembali ke pemicu saat ditutup.
  useEffect(() => {
    const asal = document.activeElement;
    const gulir = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    tutup.current?.focus();
    const tekan = (e) => e.key === 'Escape' && onTutupRef.current();
    document.addEventListener('keydown', tekan);
    return () => {
      document.removeEventListener('keydown', tekan);
      document.body.style.overflow = gulir;
      asal?.focus?.();
    };
  }, []);

  const namaFilter = filter && (conf.namaFilter?.(filter, tampilan) ?? filter);
  const kotak = r ? conf.kotak(r.ringkas, { d, filter }) : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 sm:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-rincian"
        className="flex h-full w-full max-w-310 flex-col overflow-hidden bg-white sm:h-[min(720px,100%)] sm:rounded-2xl"
      >
        <div className="flex items-start gap-3 border-b border-border px-4 py-4 sm:px-6">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
            <div className="min-w-0">
              <h2 id="judul-rincian" className="font-heading text-lg font-bold sm:text-xl">
                {judul}
              </h2>
              {subjudul && <p className="text-xs text-muted-foreground">{subjudul}</p>}
            </div>
            {filter && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F2F4F7] py-1 pr-1 pl-2.5 text-xs font-semibold">
                <Filter className="size-3" aria-hidden />
                {namaFilter}
                <button
                  type="button"
                  onClick={() => ubahFilter(null)}
                  aria-label={`Lepas filter ${namaFilter}`}
                  className="inline-flex size-6 items-center justify-center rounded-full hover:bg-white"
                >
                  <X className="size-3" aria-hidden />
                </button>
              </span>
            )}
          </div>
          <button
            ref={tutup}
            type="button"
            onClick={onTutup}
            aria-label="Tutup"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted sm:size-9"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto lg:grid lg:grid-cols-[491fr_749fr] lg:overflow-hidden">
          <section className="min-w-0 p-4 sm:p-6 lg:overflow-y-auto lg:border-r lg:border-border">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">{conf.judulGrafik(tampilan)}</h3>
              {pilihan && (
                <Pilihan
                  {...pilihan}
                  onUbah={(k) => {
                    pilihan.onUbah(k);
                    ubahFilter(null);
                  }}
                  label={`Tampilan ${judul}`}
                />
              )}
              {filter && !pilihan && (
                <button
                  type="button"
                  onClick={() => ubahFilter(null)}
                  className="min-h-11 text-xs font-semibold text-[#0B5D2A] hover:underline sm:min-h-0"
                >
                  Tampilkan semua
                </button>
              )}
            </div>
            {grafik(d, { pilih: filter, onPilih: (k) => ubahFilter(k === filter ? null : k) })}
            <p className="mt-3 text-xs text-muted-foreground">
              {filter
                ? 'Klik batang lain untuk berganti, atau klik lagi untuk melepas filter.'
                : 'Klik batang untuk menyaring daftar di kanan.'}
              {filter && pilihan && (
                <button
                  type="button"
                  onClick={() => ubahFilter(null)}
                  className="ml-2 min-h-11 font-semibold text-[#0B5D2A] hover:underline sm:min-h-0"
                >
                  Tampilkan semua
                </button>
              )}
            </p>
          </section>

          <section className="flex min-h-0 min-w-0 flex-col p-4 sm:p-6" aria-busy={hasil.memuat}>
            <PilihTab
              nilai={tab}
              onUbah={setTab}
              opsi={[
                ['rincian', 'Rincian', r ? angka(r.jumlah) : '…'],
                ...(rek ? [['rekomendasi', 'Rekomendasi', rek.poin.length]] : []),
              ]}
            />

            {hasil.galat ? (
              <Gagal pesan={hasil.galat} memuat={hasil.memuat} onCobaLagi={hasil.muatUlang} />
            ) : !r ? (
              <div className="mt-4 h-64 animate-pulse rounded-xl bg-muted" />
            ) : (
              <div
                className={cn(
                  'mt-4 flex min-h-0 flex-1 flex-col gap-3',
                  hasil.memuat && 'opacity-60',
                )}
              >
                <div className="grid gap-2 sm:grid-cols-3 sm:gap-3">
                  {kotak.map((k) => (
                    <Kotak key={k.label} {...k} />
                  ))}
                </div>
                {tab === 'rincian' || !rek ? (
                  <>
                    <p className="text-xs text-muted-foreground">{conf.keterangan(r.ringkas)}</p>
                    {r.baris.length ? (
                      <div
                        ref={daftar}
                        className="max-h-90 min-h-0 overflow-auto [scrollbar-gutter:stable] rounded-xl border border-border lg:max-h-none lg:flex-1"
                      >
                        <Tabel kolom={conf.kolom} baris={r.baris} />
                        <DaftarHp kolom={conf.kolom} baris={r.baris} />
                      </div>
                    ) : (
                      <p className="rounded-xl bg-muted px-4 py-8 text-center text-sm text-muted-foreground">
                        Tidak ada {conf.satuan} untuk pilihan ini.
                      </p>
                    )}
                    <Paginasi
                      halaman={r.halaman}
                      jumlah={r.jumlah}
                      onGanti={ubahHalaman}
                      satuan={conf.satuan}
                      label={`Halaman rincian ${judul}`}
                      perHalaman={PER_HALAMAN}
                    />
                  </>
                ) : (
                  <Rekomendasi rek={rek} />
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

/** Kunci baris untuk React: gadai, anggota, sesi, atau minggu. */
const kunciBaris = (b) =>
  b.kode ?? b.kode_anggota ?? (b.sesi ? `${b.hari}|${b.sesi}` : `${b.bulan}|${b.minggu}`);

/** ('2026-07', '2026-12') → 6 */
const jumlahBulan = (dari, sampai) =>
  (sampai.slice(0, 4) - dari.slice(0, 4)) * 12 + (sampai.slice(5, 7) - dari.slice(5, 7)) + 1;

const NADA = { baik: 'text-[#067647]', jelek: 'text-[#B42318]', waspada: 'text-[#B54708]' };

function Kotak({ label, nilai, sub, nada }) {
  return (
    <div className="min-w-0 rounded-xl bg-[#F5F7F6] px-3 py-2.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn('truncate font-heading text-lg font-bold', NADA[nada])}>{nilai}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

/** Laptop: tabel dengan judul kolom menempel saat digulir. */
function Tabel({ kolom, baris }) {
  return (
    // table-fixed + lebar kolom tetap: bentuk tabel tidak berubah saat isi atau filter berganti.
    <table className="hidden w-full table-fixed text-left text-sm sm:table">
      <colgroup>
        {kolom.map((k) => (
          <col key={k.judul} style={{ width: k.lebar }} />
        ))}
      </colgroup>
      <thead className="sticky top-0 bg-[#F5F7F6] text-xs text-muted-foreground">
        <tr>
          {kolom.map((k) => (
            <th
              key={k.judul}
              className={cn('px-3 py-2 font-medium whitespace-nowrap', k.kanan && 'text-right')}
            >
              {k.judul}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {baris.map((b) => (
          <tr key={kunciBaris(b)} className="border-t border-border align-middle">
            {kolom.map((k) => (
              <td
                key={k.judul}
                className={cn('px-3 py-2.5 break-words tabular-nums', k.kanan && 'text-right')}
              >
                {k.isi(b)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** HP: satu blok per baris, kolom pertama sebagai judul. */
function DaftarHp({ kolom, baris }) {
  const [utama, ...lain] = kolom;
  return (
    <ul className="divide-y divide-border sm:hidden">
      {baris.map((b) => (
        <li key={kunciBaris(b)} className="space-y-1.5 px-3 py-2.5 text-sm">
          {utama.isi(b)}
          {lain.map((k) => (
            <div key={k.judul} className="flex items-start justify-between gap-3">
              <span className="pt-0.5 text-xs text-muted-foreground">{k.judul}</span>
              <div className="min-w-0 text-right tabular-nums">{k.isi(b)}</div>
            </div>
          ))}
        </li>
      ))}
    </ul>
  );
}

function Rekomendasi({ rek }) {
  return (
    <div className="min-h-0 flex-1 space-y-3 overflow-y-auto">
      <p className="text-sm text-[#344054]">{rek.pembuka}</p>
      {rek.poin.length > 0 && (
        <ol className="space-y-3">
          {rek.poin.map((p, i) => (
            <li key={p.judul} className="flex gap-3">
              <span
                className="flex size-6 shrink-0 items-center justify-center rounded-full bg-[#99FF00] text-xs font-bold text-secondary"
                aria-hidden
              >
                {i + 1}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#101828]">{p.judul}</p>
                <p className="text-xs text-muted-foreground">{p.isi}</p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Gagal({ pesan, memuat, onCobaLagi }) {
  return (
    <div className="mt-4 flex flex-col items-center gap-3 rounded-xl bg-muted px-4 py-8 text-center">
      <AlertCircle className="size-6 text-destructive" aria-hidden />
      <p className="text-sm">
        <span className="font-semibold">Rincian belum dapat dimuat.</span>{' '}
        <span className="text-muted-foreground">{pesan}</span>
      </p>
      <Button variant="outline" loading={memuat} onClick={onCobaLagi}>
        {!memuat && <RefreshCw className="size-4" aria-hidden />} Coba lagi
      </Button>
    </div>
  );
}
