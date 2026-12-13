import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CalendarDays, ChevronLeft, ChevronRight, Download, Lock, Search } from 'lucide-react';
import { api } from '@/api/axios';
import { ambilTransaksiPemantauan } from '@/api/ringkasan';
import { Alert } from '@/components/ui/alert';
import { kelasBarTabPonsel, kelasTabPonsel } from '@/features/anggota/Alur';
import { useJudul } from '@/features/anggota/useJudul';
import { IkonPeringatan, IkonPermata } from '@/features/pengurus/ikon';
import { Lencana } from '@/features/pengurus/pemantauan/Lencana';
import { PilSaring, SaringanGadai, kelasPil } from '@/features/pengurus/SaringanGadai';
import { rentangTempo } from '@/features/pengurus/tempo';
import { ringkasPrediksi } from '@/features/pengurus/pemantauan/prediksi';
import { kartu } from '@/features/pengurus/verifikasi/gaya';
import { formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import { daftarBulan, labelBulan, pengajuanBulan, rupiahRingkas, tanggalSingkat } from './format';
import { PengajuanTab } from './PengajuanPage';

const STATUS = {
  gadai_aktif: ['Aktif', 'bg-[#eff4ff] text-[#1d4ed8]'],
  menunggak: ['Menunggak', 'bg-[#fdecec] text-[#dc2626]'],
  ditebus: ['Ditebus', 'bg-[#e7f6ec] text-[#059638]'],
  dilelang: ['Dilelang', 'bg-[#fef0c7] text-[#b54708]'],
  terjual: ['Terjual', 'bg-[#f2f4f7] text-[#344054]'],
};
const FILTER_STATUS = [
  ['semua', 'Status'],
  ['gadai_aktif', 'Aktif'],
  ['menunggak', 'Menunggak'],
  ['ditebus', 'Ditebus'],
  ['dilelang', 'Dilelang'],
  ['terjual', 'Terjual'],
];
// Kartu Pemantauan (Figma P06): [penanda, judul, keterangan, ikon, gelap]
const KARTU = [
  ['menunggak', 'Menunggak', '1–2 jatuh tempo lewat', IkonPeringatan, false],
  ['mendekati_lelang', 'Mendekati batas lelang', '3 jatuh tempo lewat', IkonPeringatan, false],
  ['siap_lelang', 'Melewati batas lelang', '4 jatuh tempo lewat', IkonPermata, true],
];
const BERISIKO = KARTU.map(([p]) => p);
const PER_HALAMAN = 20;

const th = 'text-xs font-semibold tracking-[0.6px] text-muted-foreground uppercase';
const kolomDaftar =
  'lg:grid lg:grid-cols-[130px_minmax(0,1fr)_minmax(0,1fr)_120px_110px_150px_90px_16px] lg:items-center lg:gap-3';
const kolomPantau =
  'lg:grid lg:grid-cols-[130px_minmax(0,1fr)_minmax(0,1fr)_100px_120px_190px] lg:items-center lg:gap-3';

function Chip({ isi: [label, gaya] }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full py-1 pr-3 pl-2.5 text-xs font-semibold whitespace-nowrap',
        gaya,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {label}
    </span>
  );
}

function Anggota({ nama, kode }) {
  return (
    <span className="min-w-0">
      <span className="block truncate text-sm font-medium text-[#101828]">{nama}</span>
      <span className="block text-xs text-muted-foreground">{kode}</span>
    </span>
  );
}

function Halaman({ halaman, total, onGanti, keterangan }) {
  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
      <span>{keterangan}</span>
      {total > 1 ? (
        <span className="flex items-center gap-1">
          <button
            type="button"
            aria-label="Halaman sebelumnya"
            disabled={halaman <= 1}
            onClick={() => onGanti(halaman - 1)}
            className="inline-flex size-11 items-center justify-center rounded-full hover:bg-muted disabled:opacity-40"
          >
            <ChevronLeft className="size-4" />
          </button>
          {halaman} / {total}
          <button
            type="button"
            aria-label="Halaman berikutnya"
            disabled={halaman >= total}
            onClick={() => onGanti(halaman + 1)}
            className="inline-flex size-11 items-center justify-center rounded-full hover:bg-muted disabled:opacity-40"
          >
            <ChevronRight className="size-4" />
          </button>
        </span>
      ) : (
        <span
          className="flex size-9 items-center justify-center rounded-xl bg-muted"
          title="Hanya baca"
        >
          <Lock className="size-3.5" aria-label="Hanya baca" />
        </span>
      )}
    </div>
  );
}

function DaftarTransaksi({ status, saringan, onTotal }) {
  const [halaman, setHalaman] = useState(1);
  const [hasil, setHasil] = useState(null);
  const [galat, setGalat] = useState('');

  useEffect(() => {
    let aktif = true;
    ambilTransaksiPemantauan({ status, page: halaman, limit: PER_HALAMAN, ...saringan }).then(
      (r) => {
        if (!aktif) return;
        setHasil(r);
        if (status === 'semua' && !Object.keys(saringan).length) onTotal(r.meta.total);
      },
      (err) => aktif && setGalat(err.message),
    );
    return () => {
      aktif = false;
    };
  }, [status, halaman, onTotal, saringan]);

  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!hasil) return <p className="text-sm text-muted-foreground">Memuat transaksi…</p>;
  if (hasil.items.length === 0)
    return <p className="text-sm text-muted-foreground">Tidak ada transaksi.</p>;

  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-border">
        <div className={cn(kolomDaftar, 'hidden h-10 border-b border-border bg-muted px-4', th)}>
          <span>Kode</span>
          <span>Anggota</span>
          <span>Barang</span>
          <span>Pokok</span>
          <span>Jatuh tempo</span>
          <span>Status pembayaran</span>
          <span>Status</span>
          <span />
        </div>
        <ul>
          {hasil.items.map((t) => {
            const aktif = t.status === 'gadai_aktif' || t.status === 'menunggak';
            return (
              <li key={t.id} className="border-b border-border last:border-0">
                <Link
                  to={`/pemilik/transaksi/${t.kode}`}
                  className={cn(
                    kolomDaftar,
                    'grid gap-1 px-4 py-3 text-sm hover:bg-muted/60 max-sm:grid-cols-[minmax(0,1fr)]',
                  )}
                >
                  {/* HP (Figma MP04): kode + lencana, nama & barang, pokok, chevron. */}
                  <span className="flex items-center gap-2 sm:hidden">
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0b5d2a]">{t.kode}</span>
                        {aktif ? (
                          <Lencana penanda={t.penanda_pemantauan} />
                        ) : (
                          <Chip isi={STATUS[t.status] ?? [t.status, 'bg-muted']} />
                        )}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {t.anggota.nama_sesuai_ktp}, {t.nama_barang_snap}
                      </span>
                      <span className="block font-semibold text-[#101828]">
                        {formatRupiah(t.pinjaman_disetujui)}
                      </span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </span>
                  <span className="font-semibold text-[#0b5d2a] max-sm:hidden">{t.kode}</span>
                  <span className="min-w-0 max-sm:hidden">
                    <Anggota nama={t.anggota.nama_sesuai_ktp} kode={t.anggota.kode_anggota} />
                  </span>
                  <span className="min-w-0 truncate text-[#101828] max-sm:hidden">
                    {t.nama_barang_snap}
                  </span>
                  <span className="text-[#101828] max-sm:hidden">
                    {formatRupiah(t.pinjaman_disetujui)}
                  </span>
                  <span className="text-muted-foreground max-sm:hidden">
                    {aktif ? tanggalSingkat(t.jatuh_tempo) : '—'}
                  </span>
                  <span className="max-sm:hidden">
                    {aktif ? <Lencana penanda={t.penanda_pemantauan} /> : '—'}
                  </span>
                  <span className="max-sm:hidden">
                    <Chip isi={STATUS[t.status] ?? [t.status, 'bg-muted']} />
                  </span>
                  <ChevronRight
                    className="hidden size-4 text-muted-foreground lg:block"
                    aria-hidden
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
      <Halaman
        halaman={halaman}
        total={hasil.meta.total_halaman}
        onGanti={setHalaman}
        keterangan={`Menampilkan ${hasil.items.length} dari ${hasil.meta.total} transaksi`}
      />
    </>
  );
}

function Pemantauan({ data, galat }) {
  const [halaman, setHalaman] = useState(1);
  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!data) return <p className="text-sm text-muted-foreground">Memuat pemantauan…</p>;

  const berisiko = data.data.filter((t) => BERISIKO.includes(t.penanda));
  const total = Math.max(1, Math.ceil(berisiko.length / PER_HALAMAN));
  const tampil = berisiko.slice((halaman - 1) * PER_HALAMAN, halaman * PER_HALAMAN);

  return (
    <div className="space-y-4">
      <ul className="grid gap-3 sm:grid-cols-3">
        {KARTU.map(([penanda, judul, sub, Ikon, gelap]) => {
          const baris = berisiko.filter((t) => t.penanda === penanda);
          const pokok = baris.reduce((n, t) => n + t.pinjaman, 0);
          return (
            <li
              key={penanda}
              className={cn('rounded-3xl p-5', gelap ? 'bg-secondary text-white' : 'bg-white')}
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium">{judul}</p>
                <span
                  className={cn(
                    'flex size-8 items-center justify-center rounded-full',
                    gelap ? 'bg-white/12 text-[#99ff00]' : 'bg-[#fdecec] text-[#dc2626]',
                  )}
                >
                  <Ikon className="size-4" />
                </span>
              </div>
              <p
                className={cn(
                  'mt-1 font-heading text-3xl font-bold',
                  gelap ? 'text-[#99ff00]' : 'text-[#dc2626]',
                )}
              >
                {data.ringkasan[penanda] ?? 0}
              </p>
              <p className={cn('mt-2 text-xs', gelap ? 'text-white/75' : 'text-muted-foreground')}>
                {sub}, {rupiahRingkas(pokok)} pokok
              </p>
            </li>
          );
        })}
      </ul>

      <section className={kartu} aria-labelledby="judul-mendesak">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 id="judul-mendesak" className="font-heading font-bold text-[#101828]">
            Urut paling mendesak
          </h2>
          <p className="inline-flex items-center gap-1.5 rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground max-sm:w-full">
            <Lock className="size-3.5" aria-hidden /> Tindak lanjut & penandaan lelang dilakukan
            Pengurus
          </p>
        </div>
        {berisiko.length === 0 ? (
          <p className="text-sm text-muted-foreground">Tidak ada gadai berisiko.</p>
        ) : (
          <>
            <div className="overflow-hidden rounded-2xl border border-border">
              <div
                className={cn(kolomPantau, 'hidden h-10 border-b border-border bg-muted px-4', th)}
              >
                <span>Kode</span>
                <span>Anggota</span>
                <span>Barang</span>
                <span>Belum dibayar</span>
                <span>Pokok</span>
                <span>Status pembayaran, risiko</span>
              </div>
              <ul>
                {tampil.map((t) => {
                  const p = ringkasPrediksi(t.prediksi);
                  return (
                    <li key={t.kode} className="border-b border-border last:border-0">
                      <Link
                        to={`/pemilik/transaksi/${t.kode}`}
                        className={cn(
                          kolomPantau,
                          'grid gap-1 px-4 py-3 text-sm hover:bg-muted/60 max-sm:grid-cols-[minmax(0,1fr)]',
                        )}
                      >
                        {/* HP (Figma MP06): kode + lencana & risiko, nama/barang/bulan, pokok. */}
                        <span className="flex items-center gap-2 sm:hidden">
                          <span className="min-w-0 flex-1">
                            <span className="flex items-start justify-between gap-2">
                              <span className="font-semibold text-[#0b5d2a]">{t.kode}</span>
                              <span className="flex flex-col items-end gap-0.5">
                                <Lencana penanda={t.penanda} />
                                <span
                                  className={cn(
                                    'text-xs',
                                    p ? p.gaya.split(' ')[1] : 'text-[#6941c6]',
                                  )}
                                >
                                  {p
                                    ? `Risiko ${p.label.toLowerCase()}, ${p.persen}`
                                    : 'Prediksi belum tersedia'}
                                </span>
                              </span>
                            </span>
                            <span className="block truncate text-xs text-muted-foreground">
                              {t.anggota.nama}, {t.nama_barang}, {t.bulan_tertunggak} bulan
                            </span>
                            <span className="block font-semibold text-[#101828]">
                              {formatRupiah(t.pinjaman)}
                            </span>
                          </span>
                          <ChevronRight
                            className="size-4 shrink-0 text-muted-foreground"
                            aria-hidden
                          />
                        </span>
                        <span className="font-semibold text-[#0b5d2a] max-sm:hidden">{t.kode}</span>
                        <span className="min-w-0 max-sm:hidden">
                          <Anggota nama={t.anggota.nama} kode={t.anggota.kode_anggota} />
                        </span>
                        <span className="min-w-0 truncate text-[#101828] max-sm:hidden">
                          {t.nama_barang}
                        </span>
                        <span className="font-semibold text-[#dc2626] max-sm:hidden">
                          {t.bulan_tertunggak} bulan
                        </span>
                        <span className="text-[#101828] max-sm:hidden">
                          {formatRupiah(t.pinjaman)}
                        </span>
                        <span className="flex flex-col items-start gap-0.5 max-sm:hidden">
                          <Lencana penanda={t.penanda} />
                          <span
                            className={cn(
                              'text-xs',
                              p ? cn('font-semibold', p.gaya.split(' ')[1]) : 'text-[#667085]',
                            )}
                          >
                            {p ? `Prediksi ${p.label.toLowerCase()}` : 'Belum ada prediksi'}
                          </span>
                          {p && (
                            <span className="text-xs text-[#667085]">
                              <span className="font-semibold text-[#101828]">
                                {p.kesimpulan}
                                {p.alasan && '.'}
                              </span>
                              {p.alasan && ` ${p.alasan}`}
                            </span>
                          )}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
            <Halaman
              halaman={halaman}
              total={total}
              onGanti={setHalaman}
              keterangan={`${berisiko.length} gadai berisiko`}
            />
          </>
        )}
      </section>
    </div>
  );
}

/** Transaksi Pemilik, hanya baca (Figma P04 "Transaksi", P06 "Pemantauan", P07 "Pengajuan"). */
export function TransaksiPage() {
  const [param, setParam] = useSearchParams();
  const tab = ['pemantauan', 'pengajuan'].includes(param.get('tab')) ? param.get('tab') : 'daftar';
  const [status, setStatus] = useState('semua');
  const [jenis, setJenis] = useState('');
  const [tempo, setTempo] = useState('');
  const [kata, setKata] = useState('');
  const [cari, setCari] = useState('');
  const saringan = useMemo(
    () => ({
      ...(cari && { cari }),
      ...(jenis && { jenis_barang_id: jenis }),
      ...rentangTempo(tempo),
    }),
    [cari, jenis, tempo],
  );
  const [jumlah, setJumlah] = useState(null);
  const [pantau, setPantau] = useState(null);
  const [galatPantau, setGalatPantau] = useState('');
  const [pengajuan, setPengajuan] = useState(null);
  const [galatPengajuan, setGalatPengajuan] = useState('');
  const pilihanBulan = useMemo(() => daftarBulan(pengajuan), [pengajuan]);
  const [bulan, setBulan] = useState(() => daftarBulan([])[0]);
  useJudul(
    'Transaksi',
    {
      daftar: 'Daftar dan status semua transaksi gadai',
      pemantauan: 'Pemantauan risiko transaksi, baca saja',
      pengajuan: 'Pengajuan gadai online, baca saja',
    }[tab],
  );

  useEffect(() => {
    api.get('/pemantauan').then(
      (r) => setPantau(r.data),
      (err) => setGalatPantau(err.message),
    );
    api.get('/pengajuan').then(
      (r) => setPengajuan(r.data.pengajuan),
      (err) => setGalatPengajuan(err.message),
    );
  }, []);

  const jumlahBerisiko = pantau && BERISIKO.reduce((n, p) => n + (pantau.ringkasan[p] ?? 0), 0);
  const TAB = [
    ['daftar', 'Daftar transaksi', jumlah],
    ['pemantauan', 'Pemantauan', jumlahBerisiko],
    ['pengajuan', 'Pengajuan', pengajuan && pengajuanBulan(pengajuan, bulan).length],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          className={cn(
            'flex max-w-full gap-1 overflow-x-auto rounded-full bg-white p-1',
            kelasBarTabPonsel,
          )}
        >
          {TAB.map(([nilai, label, n]) => (
            <button
              key={nilai}
              type="button"
              role="tab"
              aria-selected={tab === nilai}
              onClick={() => setParam(nilai === 'daftar' ? {} : { tab: nilai })}
              className={cn(
                'inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-sm font-medium sm:gap-2 sm:px-4',
                kelasTabPonsel,
                tab === nilai ? 'bg-secondary text-white' : 'hover:bg-muted',
              )}
            >
              {label}
              {n != null && (
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-xs font-semibold',
                    tab === nilai ? 'bg-[#99ff00] text-secondary' : 'bg-muted',
                  )}
                >
                  {n}
                </span>
              )}
            </button>
          ))}
        </div>
        {tab === 'daftar' && (
          <div className="flex flex-wrap items-center gap-2">
            {/* Cari dengan Enter (Figma P04 tanpa tombol Cari). */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setCari(kata.trim());
              }}
              className="min-w-0 flex-1 max-sm:basis-full sm:w-52 sm:flex-none"
            >
              <label className="flex min-h-11 min-w-0 items-center gap-2 rounded-full bg-white px-4">
                <Search className="size-4 shrink-0 text-[#667085]" aria-hidden />
                <span className="sr-only">Cari kode GD, barang, atau anggota</span>
                <input
                  type="search"
                  value={kata}
                  onChange={(e) => {
                    setKata(e.target.value);
                    if (!e.target.value) setCari('');
                  }}
                  maxLength={100}
                  placeholder="Cari kode / nama"
                  className="w-full min-w-0 bg-transparent text-base outline-none sm:text-sm"
                />
              </label>
            </form>
            <PilSaring>
              <select
                aria-label="Status"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                className={kelasPil}
              >
                {FILTER_STATUS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </PilSaring>
            <SaringanGadai jenis={jenis} tempo={tempo} onJenis={setJenis} onTempo={setTempo} pil />
          </div>
        )}
        {tab === 'pengajuan' && (
          <label className="relative inline-flex">
            <CalendarDays
              className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-[#101828] max-sm:left-3 max-sm:size-3.5"
              aria-hidden
            />
            <span className="sr-only">Bulan</span>
            <select value={bulan} onChange={(e) => setBulan(e.target.value)} className={kelasPil}>
              {pilihanBulan.map((b) => (
                <option key={b} value={b}>
                  {labelBulan(b)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {tab === 'daftar' && (
        <section className={kartu} aria-label="Daftar transaksi">
          <DaftarTransaksi
            key={`${status}|${cari}|${jenis}|${tempo}`}
            status={status}
            saringan={saringan}
            onTotal={setJumlah}
          />
          <Link
            to="/pemilik/rekap"
            className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-full bg-muted px-4 text-sm font-semibold text-[#101828] hover:bg-[#eceeed]"
          >
            <Download className="size-4" aria-hidden /> Rekap & ekspor
          </Link>
        </section>
      )}
      {tab === 'pemantauan' && <Pemantauan data={pantau} galat={galatPantau} />}
      {tab === 'pengajuan' && (
        <PengajuanTab daftar={pengajuan} galat={galatPengajuan} bulan={bulan} />
      )}
    </div>
  );
}
