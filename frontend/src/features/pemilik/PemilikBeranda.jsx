import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { ambilProfil } from '@/api/auth';
import { ambilRingkasan, ambilRingkasanDasbor } from '@/api/ringkasan';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { IkonJam, IkonPeringatan, IkonPermata } from '@/features/pengurus/ikon';
import { kartu } from '@/features/pengurus/verifikasi/gaya';
import { cn } from '@/lib/utils';
import { rupiahRingkas } from './format';
import { useAmbangHari } from '@/features/pengurus/useParameter';

// Sorotan risiko (Figma P02): [kunci berisiko, judul, keterangan, ikon, gaya ikon]
const RISIKO = [
  [
    'mendekati_jatuh_tempo',
    'Mendekati jatuh tempo',
    'dalam {n} hari',
    IkonJam,
    'bg-[#fef4e2] text-[#d97706]',
  ],
  ['menunggak', 'Menunggak', '1–2 jatuh tempo', IkonPeringatan, 'bg-[#fdecec] text-[#dc2626]'],
  [
    'mendekati_lelang',
    'Mendekati batas lelang',
    '3 jatuh tempo',
    IkonPeringatan,
    'bg-[#fdecec] text-[#dc2626]',
  ],
  [
    'siap_lelang',
    'Melewati batas lelang',
    '4 jatuh tempo atau lebih',
    IkonPermata,
    'bg-white/12 text-[#99ff00]',
  ],
];

const hariIni = () =>
  new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(new Date());

function Kpi({ judul, nilai, sub, gelap }) {
  return (
    <div className={cn('min-w-0 rounded-3xl p-4', gelap ? 'bg-secondary text-white' : 'bg-white')}>
      <p className={cn('text-xs', gelap ? 'text-white/75' : 'text-muted-foreground')}>{judul}</p>
      <p
        className={cn(
          'mt-2 font-heading text-xl font-bold wrap-break-word',
          gelap ? 'text-[#99ff00]' : 'text-[#101828]',
        )}
      >
        {nilai}
      </p>
      <p className={cn('mt-1 text-xs', gelap ? 'text-white/75' : 'text-muted-foreground')}>{sub}</p>
    </div>
  );
}

/** Beranda Pemilik (Figma "P02 Beranda — Pemilik" 99:3413). Hanya baca. */
export function PemilikBeranda() {
  const ambang = useAmbangHari();
  const [nama, setNama] = useState('');
  useJudul(nama ? `Halo, ${nama}` : 'Beranda', hariIni());
  const [dasbor, setDasbor] = useState(null);
  const [berisiko, setBerisiko] = useState(null);
  const [galat, setGalat] = useState('');

  useEffect(() => {
    ambilProfil().then(
      (p) => setNama(p.username),
      () => {},
    );
    ambilRingkasanDasbor().then(setDasbor, (err) => setGalat(err.message));
    ambilRingkasan().then(
      (d) => setBerisiko(d.peringatan.berisiko),
      (err) => setGalat(err.message),
    );
  }, []);

  const bulan = dasbor?.grafik_bulanan ?? [];
  const [lalu, ini] = bulan.slice(-2);
  const maksBunga = Math.max(1, ...bulan.map((b) => b.bunga_diterima));
  const banding = ini && [
    ['Pinjaman cair', ini.pinjaman_cair, lalu.pinjaman_cair],
    ['Bunga diterima', ini.bunga_diterima, lalu.bunga_diterima],
  ];

  return (
    <div className="space-y-4">
      {galat && <Alert variant="error">{galat}</Alert>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi
          gelap
          judul="Transaksi aktif"
          nilai={dasbor ? dasbor.jumlah_gadai_aktif : '…'}
          sub="gadai berjalan"
        />
        <Kpi
          judul="Pokok beredar"
          nilai={dasbor ? rupiahRingkas(dasbor.total_pinjaman_beredar) : '…'}
          sub="pinjaman aktif"
        />
        <Kpi
          judul="Bunga bulan ini"
          nilai={dasbor ? rupiahRingkas(dasbor.bunga_diterima_bulan_ini) : '…'}
          sub="bunga diterima"
        />
        <Kpi
          judul="Menunggak"
          nilai={dasbor ? dasbor.jumlah_menunggak : '…'}
          sub="lewat jatuh tempo"
        />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section className={kartu} aria-labelledby="judul-risiko">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 id="judul-risiko" className="font-heading font-bold text-[#101828]">
              Sorotan risiko
            </h2>
            <Link
              to="/pemilik/transaksi?tab=pemantauan"
              className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-[#0b5d2a] hover:underline"
            >
              Buka Pemantauan <ChevronRight className="size-4" aria-hidden />
            </Link>
          </div>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {RISIKO.map(([kunci, judul, subAsli, Ikon, gayaIkon]) => {
              const sub = subAsli.replace('{n}', ambang);
              const gelap = kunci === 'siap_lelang';
              return (
                <li
                  key={kunci}
                  className={cn('rounded-2xl p-3', gelap ? 'bg-secondary text-white' : 'bg-muted')}
                >
                  <span
                    className={cn('flex size-8 items-center justify-center rounded-full', gayaIkon)}
                  >
                    <Ikon className="size-4" />
                  </span>
                  <p
                    className={cn(
                      'mt-3 font-heading text-xl font-bold',
                      gelap ? 'text-[#99ff00]' : 'text-[#101828]',
                    )}
                  >
                    {berisiko ? (berisiko[kunci] ?? 0) : '…'}
                  </p>
                  <p className="text-sm font-medium">{judul}</p>
                  <p className={cn('text-xs', gelap ? 'text-white/75' : 'text-muted-foreground')}>
                    {sub}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>

        <section className={kartu} aria-labelledby="judul-banding">
          <h2 id="judul-banding" className="font-heading font-bold text-[#101828]">
            Bulan ini vs bulan lalu
          </h2>
          {banding ? (
            <>
              <p className="mt-1 mb-4 flex flex-wrap gap-x-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-[#16a34a]" aria-hidden />
                  {ini.periode} (berjalan)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-[#e4e7ec]" aria-hidden />
                  {lalu.periode}
                </span>
              </p>
              <dl className="space-y-4">
                {banding.map(([label, a, b]) => {
                  const maks = Math.max(1, a, b);
                  return (
                    <div key={label}>
                      <div className="flex justify-between gap-2 text-sm">
                        <dt className="text-[#101828]">{label}</dt>
                        <dd className="font-semibold text-[#101828]">
                          {rupiahRingkas(a)} vs {rupiahRingkas(b)}
                        </dd>
                      </div>
                      <div className="mt-1.5 space-y-1" aria-hidden>
                        <div
                          className="h-1.5 rounded-full bg-[#16a34a]"
                          style={{ width: `${(a / maks) * 100}%` }}
                        />
                        <div
                          className="h-1.5 rounded-full bg-[#e4e7ec]"
                          style={{ width: `${(b / maks) * 100}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </dl>
            </>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">
              {dasbor ? 'Belum ada data.' : 'Memuat…'}
            </p>
          )}
        </section>
      </div>

      <section className={kartu} aria-labelledby="judul-bunga">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="judul-bunga" className="font-heading font-bold text-[#101828]">
              Pendapatan bunga 6 bulan
            </h2>
            {bulan.length > 0 && (
              <p className="text-xs text-muted-foreground">
                {rupiahRingkas(bulan.reduce((n, b) => n + b.bunga_diterima, 0))}, {bulan[0].periode}{' '}
                – {bulan.at(-1).periode}
              </p>
            )}
          </div>
          <Link
            to="/pemilik/analitik"
            className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-[#0b5d2a] hover:underline"
          >
            Lihat analitik <ChevronRight className="size-4" aria-hidden />
          </Link>
        </div>
        {bulan.length > 0 ? (
          <ul className="mt-4 flex h-52 items-end gap-2 sm:gap-4">
            {bulan.map((b, i) => {
              const terakhir = i === bulan.length - 1;
              return (
                <li
                  key={b.periode}
                  className="flex h-full min-w-0 flex-1 flex-col items-center gap-1.5"
                >
                  <span className="text-xs font-semibold text-[#101828]">
                    {rupiahRingkas(b.bunga_diterima, false)}
                  </span>
                  <span className="flex w-full flex-1 items-end">
                    <span
                      className={cn(
                        'block w-full rounded-lg',
                        terakhir ? 'bg-[#b6f24a]' : 'bg-[#e7f6ec]',
                      )}
                      style={{ height: `${Math.max(2, (b.bunga_diterima / maksBunga) * 100)}%` }}
                    />
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {b.periode.split(' ')[0]}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            {dasbor ? 'Belum ada data.' : 'Memuat…'}
          </p>
        )}
      </section>
    </div>
  );
}
