import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, Download, Lock, Search } from 'lucide-react';
import { api } from '@/api/axios';
import { ambilTransaksiPemantauan } from '@/api/ringkasan';
import { Alert } from '@/components/ui/alert';
import { kelasBarTabPonsel, kelasTabPonsel } from '@/features/anggota/Alur';
import { useJudul } from '@/features/anggota/useJudul';
import { IkonPeringatan, IkonPermata } from '@/features/pengurus/ikon';
import { keteranganPenanda } from '@/features/pengurus/pemantauan/kontak';
import { Lencana, LencanaRisiko, TandaPenanda } from '@/features/pengurus/pemantauan/Lencana';
import { PilBagian } from '@/features/pengurus/pemantauan/PilBagian';
import { bacaPenanda, GRUP, saringGrup, SEGMEN } from '@/features/pengurus/pemantauan/segmen';
import { PilihanBulat } from '@/features/pengurus/PilihanBulat';
import { SaringanGadai } from '@/features/pengurus/SaringanGadai';
import { rentangTempo } from '@/features/pengurus/tempo';
import {
  pilihanRisiko,
  ringkasPrediksi,
  tanggalPendek,
} from '@/features/pengurus/pemantauan/prediksi';
import { Paginasi } from '@/features/pengurus/pemantauan/Paginasi';
import { PER_HALAMAN } from '@/features/pengurus/pemantauan/halaman';
import { kartu, pill, warna } from '@/features/pengurus/verifikasi/gaya';
import { formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import { cocokPantau, daftarBulan, labelBulan, rupiahRingkas, tanggalSingkat } from './format';
import { PengajuanTab } from './PengajuanPage';

const STATUS = {
  gadai_aktif: ['Aktif', 'bg-[#eff4ff] text-[#1d4ed8]'],
  menunggak: ['Menunggak', 'bg-[#fdecec] text-[#dc2626]'],
  ditebus: ['Ditebus', 'bg-[#e7f6ec] text-[#059638]'],
  dilelang: ['Dilelang', 'bg-[#fef0c7] text-[#b54708]'],
  terjual: ['Terjual', 'bg-[#f2f4f7] text-[#344054]'],
};
const FILTER_STATUS = [
  ['semua', 'Semua status'],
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
const SEGMEN_PEMILIK = SEGMEN.filter(([k]) => k !== 'dilelang');
// Dropdown setinggi kotak cari, sama dengan Pengajuan pengurus.
const DROPDOWN = 'min-h-11 text-sm font-semibold text-[#101828] max-sm:min-h-9 max-sm:text-xs';

const th = 'text-xs font-semibold tracking-[0.6px] text-muted-foreground uppercase';
const kolomDaftar =
  'lg:grid lg:grid-cols-[130px_minmax(0,1fr)_minmax(0,1fr)_120px_110px_150px_90px_16px] lg:items-center lg:gap-3';
// Kolom tabel Pemantauan sama dengan Pengurus: gadai, anggota, prediksi, status pembayaran, aksi.
const KOLOM_PANTAU =
  'lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1.5fr)_minmax(0,1.15fr)_148px] lg:items-center lg:gap-4';

/** Kerangka baris saat data dimuat (sama dengan Pengurus). */
function BarisMemuat() {
  return (
    <ul className="divide-y divide-[#e4e7ec] rounded-2xl border border-[#e4e7ec]" aria-hidden>
      {[0, 1, 2].map((i) => (
        <li key={i} className="flex animate-pulse items-center gap-4 px-4 py-4">
          <span className="h-4 w-24 rounded-full bg-[#f2f4f7]" />
          <span className="h-4 flex-1 rounded-full bg-[#f2f4f7]" />
          <span className="hidden h-4 w-32 rounded-full bg-[#f2f4f7] sm:block" />
          <span className="h-8 w-24 rounded-full bg-[#f2f4f7]" />
        </li>
      ))}
    </ul>
  );
}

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

/** Kotak cari putih + tombol Cari (sama dengan Pengurus); kosongkan isian = hapus pencarian. */
function KotakCari({ kata, onKata, onCari, label }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onCari(kata.trim());
      }}
      className="flex min-w-0 flex-1 gap-2 max-sm:basis-full sm:w-80 sm:flex-none"
    >
      <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-white px-4">
        <Search className="size-4 shrink-0 text-[#667085]" aria-hidden />
        <span className="sr-only">{label}</span>
        <input
          type="search"
          value={kata}
          onChange={(e) => {
            onKata(e.target.value);
            if (!e.target.value) onCari('');
          }}
          maxLength={100}
          placeholder="Cari kode / nama"
          className="w-full min-w-0 bg-transparent text-base outline-none placeholder:text-[#667085] sm:text-sm"
        />
      </label>
      <button type="submit" className={cn(pill, warna.gelap, 'h-11 px-5')}>
        Cari
      </button>
    </form>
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
      <div className="mt-3">
        <Paginasi
          halaman={halaman}
          jumlah={hasil.meta.total}
          onGanti={setHalaman}
          satuan="transaksi"
          label="Halaman daftar transaksi"
        />
      </div>
    </>
  );
}

function Pemantauan({ data, galat, saringan, onPenanda }) {
  const [halaman, setHalaman] = useState(1);
  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!data) return <BarisMemuat />;

  // Kartu tetap menghitung semua gadai berisiko; tab & saringan hanya untuk daftar (sama dengan Pengurus).
  const berisiko = data.data.filter((t) => BERISIKO.includes(t.penanda));
  const { tab, sub } = bacaPenanda(saringan.penanda);
  const { isiGrup, daftar, jumlah } = saringGrup(
    data.data.filter((t) => cocokPantau(t, saringan)),
    tab,
    sub,
  );
  const adaSaringan = Boolean(tab || saringan.cari || saringan.risiko || saringan.jenis);
  const tampil = daftar.slice((halaman - 1) * PER_HALAMAN, halaman * PER_HALAMAN);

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

      <section className={cn(kartu, 'space-y-3')} aria-labelledby="judul-prioritas">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="judul-prioritas" className="font-heading text-base font-bold text-[#101828]">
            Daftar prioritas
          </h2>
          {GRUP[tab] && (
            <div className="w-full sm:ml-auto sm:w-auto">
              <PilBagian
                label={`Saring ${SEGMEN.find(([k]) => k === tab)[1].toLowerCase()}`}
                nilai={sub}
                onPilih={(v) => onPenanda(v || tab)}
                pilihan={[
                  { nilai: '', label: 'Semua', jumlah: isiGrup.length },
                  ...GRUP[tab].map(([nilai, label]) => ({ nilai, label, jumlah: jumlah[nilai] })),
                ]}
              />
            </div>
          )}
        </div>
        <p className="inline-flex items-center gap-1.5 rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">
          <Lock className="size-3.5 shrink-0" aria-hidden /> Hanya baca. Tindak lanjut & penandaan
          lelang dilakukan Pengurus.
        </p>

        {daftar.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#e4e7ec] px-4 py-8 text-center">
            <p className="text-sm font-semibold text-[#101828]">
              {adaSaringan ? 'Tidak ada gadai yang cocok' : 'Belum ada gadai'}
            </p>
            <p className="mt-1 text-sm text-[#667085]">
              {adaSaringan
                ? 'Coba ubah tab, prediksi, jenis barang, atau kata pencarian.'
                : 'Belum ada gadai aktif saat ini.'}
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-hidden rounded-2xl border border-[#e4e7ec]">
              <div
                className={cn(
                  KOLOM_PANTAU,
                  'hidden h-10 border-b border-[#e4e7ec] bg-[#f5f7f6] px-4 text-xs font-semibold tracking-[0.6px] text-[#667085]',
                )}
                aria-hidden
              >
                <span>GADAI</span>
                <span>ANGGOTA</span>
                <span>PREDIKSI</span>
                <span className="whitespace-nowrap">STATUS PEMBAYARAN</span>
                <span />
              </div>
              <ul className="divide-y divide-[#e4e7ec]">
                {tampil.map((t) => {
                  const ke = `/pemilik/transaksi/${t.kode}`;
                  const r = ringkasPrediksi(t.prediksi);
                  return (
                    <li key={t.kode} className="px-4 py-3 hover:bg-[#fafbfa]">
                      <div className={cn(KOLOM_PANTAU, 'flex flex-col gap-3')}>
                        <div className="flex min-w-0 flex-col items-start gap-0.5">
                          <Link
                            to={ke}
                            className="-my-1 inline-flex min-h-8 items-center text-sm font-semibold text-[#0b5d2a] hover:underline"
                          >
                            {t.kode}
                          </Link>
                          <p
                            className="max-w-full truncate text-xs text-[#667085]"
                            title={t.nama_barang}
                          >
                            {t.nama_barang}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium text-[#101828]">
                            {t.anggota.nama}
                          </p>
                          <p className="text-xs text-[#667085]">
                            {t.anggota.kode_anggota ?? '-'}, {formatRupiah(t.pinjaman)}
                          </p>
                        </div>
                        <div className="min-w-0">
                          <p className="mb-1 text-[11px] font-semibold tracking-[0.6px] text-[#667085] lg:hidden">
                            PREDIKSI
                          </p>
                          {r ? (
                            <div className="flex flex-col items-start gap-1.5">
                              <LencanaRisiko
                                label={t.prediksi.label_risiko}
                                kelas="-ml-2.5 px-2.5"
                              />
                              <p className="text-xs leading-4.5 text-[#667085]">
                                <span className="font-semibold text-[#101828]">
                                  {r.kesimpulan}
                                  {r.alasan && '.'}
                                </span>
                                {r.alasan && ` ${r.alasan}`}
                              </p>
                            </div>
                          ) : (
                            <p className="text-xs text-[#667085]">Belum ada prediksi</p>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="mb-1 text-[11px] font-semibold tracking-[0.6px] text-[#667085] lg:hidden">
                            STATUS PEMBAYARAN
                          </p>
                          <TandaPenanda
                            penanda={t.penanda}
                            keterangan={keteranganPenanda(t, tanggalPendek(t.jatuh_tempo)).teks}
                          />
                        </div>
                        <div className="flex items-center lg:justify-end">
                          <Link
                            to={ke}
                            className={cn(
                              warna.lime,
                              'inline-flex min-h-11 flex-1 items-center justify-center rounded-full px-3.5 text-xs font-semibold whitespace-nowrap lg:w-37 lg:flex-none',
                            )}
                          >
                            Lihat detail
                          </Link>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
            <Paginasi
              halaman={halaman}
              jumlah={daftar.length}
              onGanti={setHalaman}
              satuan="gadai"
              label="Halaman daftar prioritas"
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
  const [kataPantau, setKataPantau] = useState('');
  const [saringPantau, setSaringPantau] = useState({
    penanda: '',
    cari: '',
    risiko: '',
    jenis: '',
  });
  const [galatPantau, setGalatPantau] = useState('');
  const [bulan, setBulan] = useState(() => daftarBulan(null)[0]);
  // Pengajuan satu bulan dari server: { bulan, d: { pengajuan, bulan_pertama } } | { bulan, galat }
  const [hasilPengajuan, setHasilPengajuan] = useState(null);
  const [bulanPertama, setBulanPertama] = useState(null);
  const pilihanBulan = useMemo(() => daftarBulan(bulanPertama), [bulanPertama]);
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
  }, []);

  // Pengajuan diambil per bulan (±100 baris), baru saat tab Pengajuan dibuka.
  const kiniPengajuan = hasilPengajuan?.bulan === bulan ? hasilPengajuan : null;
  const perluPengajuan = tab === 'pengajuan' && !kiniPengajuan;
  useEffect(() => {
    if (!perluPengajuan) return undefined;
    let usang = false;
    api.get('/pengajuan', { params: { bulan } }).then(
      (r) => {
        if (usang) return;
        setHasilPengajuan({ bulan, d: r.data.pengajuan });
        setBulanPertama(r.data.bulan_pertama);
      },
      (err) => !usang && setHasilPengajuan({ bulan, galat: err.message }),
    );
    return () => {
      usang = true;
    };
  }, [perluPengajuan, bulan]);

  const jumlahBerisiko = pantau && BERISIKO.reduce((n, p) => n + (pantau.ringkasan[p] ?? 0), 0);
  const TAB = [
    ['daftar', 'Daftar transaksi', jumlah],
    ['pemantauan', 'Pemantauan', jumlahBerisiko],
    ['pengajuan', 'Pengajuan', kiniPengajuan?.d?.length],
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
            <KotakCari
              kata={kata}
              onKata={setKata}
              onCari={setCari}
              label="Cari kode GD, barang, atau anggota"
            />
            <PilihanBulat
              label="Status"
              value={status}
              onChange={setStatus}
              kelas={DROPDOWN}
              pilihan={FILTER_STATUS.map(([nilai, label]) => ({ nilai, label }))}
            />
            <SaringanGadai
              jenis={jenis}
              tempo={tempo}
              onJenis={setJenis}
              onTempo={setTempo}
              kelas={DROPDOWN}
            />
          </div>
        )}
        {tab === 'pemantauan' && (
          <div className="flex flex-wrap items-center gap-2">
            {/* Tab penanda seperti Pengurus, tanpa tab Lelang (penandaan lelang tugas Pengurus). */}
            <div className="-mx-4 w-[calc(100%+2rem)] overflow-x-auto px-4 lg:mx-0 lg:w-auto lg:px-0">
              <div className="flex w-max gap-1 rounded-full bg-white p-1">
                {SEGMEN_PEMILIK.map(([nilai, label]) => {
                  const aktif = bacaPenanda(saringPantau.penanda).tab === nilai;
                  return (
                    <button
                      key={nilai || 'semua'}
                      type="button"
                      onClick={() => setSaringPantau((s) => ({ ...s, penanda: nilai }))}
                      aria-pressed={aktif}
                      className={cn(
                        'inline-flex min-h-11 items-center rounded-full px-3.5 text-xs font-semibold whitespace-nowrap',
                        aktif ? 'bg-[#0e2a1a] text-white' : 'text-[#667085] hover:bg-[#f5f7f6]',
                      )}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
            <KotakCari
              kata={kataPantau}
              onKata={setKataPantau}
              onCari={(v) => setSaringPantau((s) => ({ ...s, cari: v }))}
              label="Cari kode GD, barang, nama, atau kode anggota"
            />
            <PilihanBulat
              label="Prediksi risiko"
              value={saringPantau.risiko}
              onChange={(v) => setSaringPantau((s) => ({ ...s, risiko: v }))}
              kelas={DROPDOWN}
              pilihan={pilihanRisiko(pantau?.ringkasan, saringPantau.risiko).map(
                ([nilai, label]) => ({ nilai, label }),
              )}
            />
            <SaringanGadai
              jenis={saringPantau.jenis}
              onJenis={(v) => setSaringPantau((s) => ({ ...s, jenis: v }))}
              kelas={DROPDOWN}
            />
          </div>
        )}
        {tab === 'pengajuan' && (
          <PilihanBulat
            label="Bulan"
            value={bulan}
            onChange={setBulan}
            kelas={DROPDOWN}
            pilihan={pilihanBulan.map((b) => ({ nilai: b, label: labelBulan(b) }))}
          />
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
      {tab === 'pemantauan' && (
        <Pemantauan
          key={`${saringPantau.penanda}|${saringPantau.cari}|${saringPantau.risiko}|${saringPantau.jenis}`}
          data={pantau}
          galat={galatPantau}
          saringan={saringPantau}
          onPenanda={(v) => setSaringPantau((s) => ({ ...s, penanda: v }))}
        />
      )}
      {tab === 'pengajuan' && (
        <PengajuanTab
          key={bulan}
          daftar={kiniPengajuan?.d}
          galat={kiniPengajuan?.galat}
          bulan={bulan}
        />
      )}
    </div>
  );
}
