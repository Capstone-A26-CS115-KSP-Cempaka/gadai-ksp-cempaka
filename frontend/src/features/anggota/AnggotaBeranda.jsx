import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight, Clock, Gem, Inbox, Plus } from 'lucide-react';
import { ambilProfil } from '@/api/auth';
import { ambilGadaiSaya } from '@/api/gadai';
import { tandaiDibaca } from '@/api/notifikasi';
import { ambilPengajuanSaya } from '@/api/pengajuan';
import { Alert } from '@/components/ui/alert';
import { formatRupiah, formatTanggal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { lencanaGadai } from './gadai/status';
import { gaya } from './notifikasi/gaya';
import { useNotifikasi } from './notifikasi/useNotifikasi';
import { STATUS } from './pengajuan/status';
import { TeksUtuh } from './TeksUtuh';
import { useJudul } from './useJudul';

/**
 * A04 Beranda Anggota: ringkasan gadai, pengajuan berjalan, aksi cepat, dan notifikasi terbaru.
 * Modul: anggota · Penanggung jawab: Hafizh
 * Semua angka dari API yang sama dengan Gadai Saya & Pengajuan Saya, jadi tidak bisa berbeda.
 */

const HARI_INI = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
});
const TANGGAL_PENDEK = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric',
  month: 'short',
  timeZone: 'Asia/Jakarta',
});
const pendek = (d) => (d ? TANGGAL_PENDEK.format(new Date(d)) : '-');

const AKSI = [
  { to: '/anggota/ajukan/cek', label: 'Cek barang & estimasi' },
  { to: '/anggota/gadai', label: 'Lihat Gadai Saya' },
  { to: '/anggota/asisten', label: 'Tanya asisten' },
];

function Kartu({ judul, nilai, sub, gelap, kelasNilai }) {
  return (
    <div
      className={cn('min-w-0 rounded-2xl p-4', gelap ? 'bg-secondary text-white' : 'bg-background')}
    >
      <p className={cn('text-xs', gelap ? 'text-white/80' : 'text-muted-foreground')}>{judul}</p>
      <p
        className={cn(
          'mt-1 font-heading text-base font-bold whitespace-nowrap min-[400px]:text-xl sm:text-2xl',
          gelap && 'text-primary',
          kelasNilai,
        )}
      >
        {nilai}
      </p>
      <p className={cn('mt-1 text-xs', gelap ? 'text-white/80' : 'text-muted-foreground')}>{sub}</p>
    </div>
  );
}

/** Tiga langkah pengajuan: Diajukan → Diterima → Selesai (BR-11). */
function Langkah({ p }) {
  const isi = STATUS[p.status].isi; // diajukan 1, diterima 2
  const langkah = [
    ['Diajukan', p.diajukan_pada],
    ['Diterima', p.diterima_pada],
    ['Selesai', null],
  ];
  return (
    <ol className="mt-4 grid grid-cols-3 gap-2 text-xs">
      {langkah.map(([label, waktu], i) => (
        <li key={label}>
          <span
            aria-hidden
            className={cn(
              'block h-1.5 rounded-full',
              i + 1 < isi ? 'bg-success' : i + 1 === isi ? 'bg-primary' : 'bg-border',
            )}
          />
          <span className={cn('mt-1.5 block', i + 1 > isi && 'text-muted-foreground')}>
            {label}
            {i + 1 <= isi && waktu ? `, ${pendek(waktu)}` : ''}
          </span>
        </li>
      ))}
    </ol>
  );
}

function PengajuanBerjalan({ p, sekarang }) {
  if (!p) {
    return (
      <div className="flex h-full flex-col items-start justify-center gap-3">
        <p className="font-semibold">Tidak ada pengajuan berjalan</p>
        <p className="text-sm text-muted-foreground">
          Ajukan gadai online, lalu bawa barangnya ke kantor setelah pengajuan diterima.
        </p>
      </div>
    );
  }
  const sisaHari = p.batas_kedatangan
    ? Math.max(0, Math.ceil((new Date(p.batas_kedatangan) - sekarang) / 86_400_000))
    : null;
  return (
    <>
      <div className="flex flex-wrap items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-violet-50">
          <Inbox className="size-5 text-violet-600" aria-hidden />
        </span>
        <div className="min-w-0 flex-1 basis-44">
          <p className="font-semibold wrap-break-word">
            Pengajuan berjalan, <span className="whitespace-nowrap">{p.kode}</span>
          </p>
          <p className="text-xs text-muted-foreground wrap-break-word">
            {p.nama_barang}, diminta {formatRupiah(p.pinjaman_diminta)}
          </p>
        </div>
        <span
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold',
            STATUS[p.status].kelas,
          )}
        >
          <span className="size-1.5 rounded-full bg-current" aria-hidden />
          {STATUS[p.status].label}
        </span>
      </div>
      <Langkah p={p} />
      <Link
        to={`/anggota/pengajuan/${p.kode}`}
        className={cn(
          'mt-4 flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 rounded-xl p-3 text-sm',
          p.status === 'diterima' ? 'bg-warning/10' : 'bg-muted',
        )}
      >
        <Clock
          className={cn(
            'size-4 shrink-0',
            p.status === 'diterima' ? 'text-warning' : 'text-muted-foreground',
          )}
          aria-hidden
        />
        <span className="min-w-0 flex-1 basis-48">
          {p.status === 'diterima' ? (
            <>
              <span className="block font-semibold">
                Bawa barang, dokumen & KTP asli ke kantor sebelum{' '}
                {formatTanggal(p.batas_kedatangan)}
              </span>
              <span className="block text-xs text-muted-foreground">
                Sebutkan nomor <span className="whitespace-nowrap">{p.kode}</span> ke petugas
                {sisaHari !== null ? `, ${sisaHari ? `${sisaHari} hari lagi` : 'hari ini'}` : ''}
              </span>
            </>
          ) : (
            <span className="block">
              Menunggu tinjauan pengurus. Notifikasi dikirim saat ada hasil.
            </span>
          )}
        </span>
        <span className="ml-auto flex shrink-0 items-center gap-1 text-xs font-semibold text-success">
          Lihat detail <ChevronRight className="size-4" aria-hidden />
        </span>
      </Link>
    </>
  );
}

export function AnggotaBeranda() {
  const navigate = useNavigate();
  const { data: notifikasi, tandaiLokal, muat } = useNotifikasi();
  const [nama, setNama] = useState('');
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState(null);
  const [sekarang] = useState(Date.now);
  useJudul(nama ? `Halo, ${nama}` : 'Beranda', HARI_INI.format(sekarang));

  useEffect(() => {
    ambilProfil().then(
      (p) => setNama((p.anggota?.nama_sesuai_ktp ?? p.username).split(/\s+/)[0]),
      () => {},
    );
    Promise.all([ambilGadaiSaya(), ambilPengajuanSaya()]).then(
      ([g, p]) => setData({ gadai: g.transaksi, ambang: g.ambang_hari, pengajuan: p.pengajuan }),
      (err) => setGalat(err.message),
    );
  }, []);

  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!data) return <p className="text-sm text-muted-foreground">Memuat beranda…</p>;

  const aktif = data.gadai
    .filter((g) => g.status === 'gadai_aktif')
    .sort((a, b) => a.jatuh_tempo.localeCompare(b.jatuh_tempo));
  const terdekat = aktif[0];
  const sisaPokok = aktif.reduce((n, g) => n + g.pinjaman, 0);
  const bungaBulan = aktif.reduce((n, g) => n + g.bunga_per_bulan, 0);
  // GET /pengajuan terbaru dulu; ambil yang masih berjalan.
  const berjalan = data.pengajuan.find((p) => ['diajukan', 'diterima'].includes(p.status));
  const lencanaTerdekat = terdekat && lencanaGadai(terdekat, data.ambang);

  const bukaNotifikasi = (n) => {
    if (!n.dibaca) {
      tandaiLokal(n.id);
      tandaiDibaca(n.id).catch(muat);
    }
    if (n.tautan) navigate(n.tautan);
  };

  return (
    <div className="space-y-4">
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Ringkasan gadai">
        <Kartu gelap judul="Gadai aktif" nilai={aktif.length} sub="barang di gudang koperasi" />
        <Kartu
          judul="Total sisa pokok"
          nilai={formatRupiah(sisaPokok)}
          sub={`dari ${aktif.length} gadai`}
        />
        <Kartu
          judul="Jatuh tempo terdekat"
          nilai={terdekat ? pendek(terdekat.jatuh_tempo) : '-'}
          kelasNilai={terdekat && lencanaTerdekat.label !== 'Lancar' ? 'text-warning' : undefined}
          sub={
            terdekat ? (
              <TeksUtuh>
                {`${terdekat.jatuh_tempo_terlewat ? lencanaTerdekat.label : terdekat.hari_ke_jatuh_tempo ? `${terdekat.hari_ke_jatuh_tempo} hari lagi` : 'hari ini'}, ${terdekat.kode}`}
              </TeksUtuh>
            ) : (
              'tidak ada gadai aktif'
            )
          }
        />
        <Kartu
          judul="Bunga bulan ini"
          nilai={formatRupiah(bungaBulan)}
          sub="di kantor atau via transfer"
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="min-w-0 rounded-2xl bg-background p-5" aria-label="Pengajuan berjalan">
          <PengajuanBerjalan p={berjalan} sekarang={sekarang} />
        </section>
        <section className="rounded-2xl bg-background p-5" aria-labelledby="judul-aksi">
          <h2 id="judul-aksi" className="font-heading font-bold">
            Aksi cepat
          </h2>
          <div className="mt-3 grid gap-2">
            <Link
              to="/anggota/ajukan"
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground hover:brightness-95"
            >
              <Plus className="size-4" aria-hidden /> Ajukan gadai
            </Link>
            {AKSI.map(({ to, label }) => (
              <Link
                key={to}
                to={to}
                className="inline-flex min-h-11 items-center justify-center rounded-full bg-muted px-4 text-sm font-semibold hover:bg-border"
              >
                {label}
              </Link>
            ))}
          </div>
        </section>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="min-w-0 rounded-2xl bg-background p-5" aria-labelledby="judul-gadai">
          <div className="flex items-center justify-between gap-3">
            <h2 id="judul-gadai" className="font-heading font-bold">
              Gadai aktif saya
            </h2>
            <Link
              to="/anggota/gadai"
              className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-success"
            >
              Semua gadai <ChevronRight className="size-4" aria-hidden />
            </Link>
          </div>
          {aktif.length ? (
            <ul className="mt-2 grid gap-3 sm:grid-cols-2">
              {aktif.slice(0, 2).map((g) => {
                const l = lencanaGadai(g, data.ambang);
                return (
                  <li key={g.kode}>
                    <Link
                      to={`/anggota/gadai/${g.kode}`}
                      className="flex h-full flex-col gap-3 rounded-xl bg-muted p-4 hover:bg-border/60"
                    >
                      <span className="flex items-start gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-background">
                          <Gem className="size-4 text-success" aria-hidden />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold wrap-break-word">
                            {g.nama_barang}
                          </span>
                          <span className="block text-xs whitespace-nowrap text-muted-foreground">
                            {g.kode}
                          </span>
                        </span>
                      </span>
                      <span
                        className={cn(
                          'inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold',
                          l.kelas,
                        )}
                      >
                        <span className="size-1.5 rounded-full bg-current" aria-hidden />
                        {l.label}
                      </span>
                      <span className="mt-auto flex flex-wrap items-baseline justify-between gap-x-3">
                        <span className="font-heading font-bold">{formatRupiah(g.pinjaman)}</span>
                        <span className="text-xs text-muted-foreground">
                          JT {pendek(g.jatuh_tempo)}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">Belum ada gadai aktif.</p>
          )}
        </section>

        <section className="min-w-0 rounded-2xl bg-background p-5" aria-labelledby="judul-notif">
          <div className="flex items-center justify-between gap-3">
            <h2 id="judul-notif" className="font-heading font-bold">
              Notifikasi
            </h2>
            <Link
              to="/anggota/notifikasi"
              className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-success"
            >
              Semua <ChevronRight className="size-4" aria-hidden />
            </Link>
          </div>
          {notifikasi === null ? (
            <p className="mt-3 text-sm text-muted-foreground">Memuat…</p>
          ) : notifikasi.length ? (
            <ul className="mt-1 space-y-1">
              {notifikasi.slice(0, 3).map((n) => {
                const [Ikon, warna] = gaya(n);
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => bukaNotifikasi(n)}
                      className="flex min-h-11 w-full items-start gap-3 rounded-xl p-2 text-left hover:bg-muted"
                    >
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted">
                        <Ikon className={cn('size-4', warna)} aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-sm font-semibold">
                          <span className="min-w-0 truncate">{n.judul}</span>
                          {!n.dibaca && (
                            <span className="size-2 shrink-0 rounded-full bg-destructive">
                              <span className="sr-only">Belum dibaca</span>
                            </span>
                          )}
                        </span>
                        <span className="line-clamp-1 text-xs text-muted-foreground">
                          <TeksUtuh>{n.pesan}</TeksUtuh>
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">Belum ada notifikasi.</p>
          )}
        </section>
      </div>
    </div>
  );
}
