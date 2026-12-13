import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Info } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { ambilGadaiSaya } from '@/api/gadai';
import { formatRupiah, formatTanggal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { halamanDariUrl, jumlahHalaman, PER_HALAMAN } from '@/features/pengurus/pemantauan/halaman';
import { Paginasi } from '@/features/pengurus/pemantauan/Paginasi';
import { kelasBarTabPonsel } from '../Alur';
import { BannerHalaman, IkonGaris, Kosong, ikonJenis } from '../Ilustrasi';
import { useJudul } from '../useJudul';
import { WARNA_BULAN, lencanaGadai, ruasBulan } from './status';

/**
 * A10 Gadai Saya: daftar gadai milik anggota per status (FR-39, BR-05).
 * Paginasi mengikuti Pemantauan pengurus: 20 per halaman, tab & halaman di URL (?tab=&hal=).
 * Daftar milik satu anggota kecil, jadi dimuat utuh lalu dipotong di browser.
 * Modul: anggota · Penanggung jawab: Hafizh
 */

const TAB = [
  ['gadai_aktif', 'Aktif'],
  ['ditebus', 'Ditebus'],
  ['lelang', 'Lelang'],
];
// Tab Lelang memuat dua status: sedang dilelang dan sudah terjual.
const STATUS_TAB = { lelang: ['dilelang', 'terjual'] };
const INFO_BAYAR =
  'Bayar bunga atau tebus tunai di kantor, atau transfer lalu unggah bukti di aplikasi. Pembayaran transfer tercatat setelah diverifikasi Pengurus.';

/** Lencana status dengan titik berwarna. */
export function LencanaGadai({ gadai, ambang }) {
  const { label, kelas } = lencanaGadai(gadai, ambang);
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap',
        kelas,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {label}
    </span>
  );
}

/** Tombol menuju A15; berubah jadi penanda saat bukti masih menunggu (BR-24). */
export function TombolBayar({ gadai: g }) {
  return (
    <Link
      to={`/anggota/gadai/${g.kode}/bayar`}
      className={cn(
        'inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full px-6 text-center text-sm font-semibold max-sm:px-4',
        g.bukti_menunggu
          ? 'bg-warning/10 text-warning'
          : 'bg-primary text-primary-foreground hover:brightness-95',
      )}
    >
      {g.bukti_menunggu ? 'Bukti menunggu verifikasi' : `Bayar ${formatRupiah(g.tagihan_bunga)}`}
    </Link>
  );
}

const kelasLime =
  'inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground hover:brightness-95';
const kelasAbu =
  'inline-flex min-h-12 items-center justify-center rounded-full bg-muted px-6 text-sm font-semibold hover:bg-border';

/** Kartu satu gadai (Figma SA-30): tagihan bulan ini, ruas bulan bunga, lalu Lihat detail & Bayar. */
function KartuGadai({ g, ambang, daftar }) {
  const l = lencanaGadai(g, ambang);
  const ruas = ruasBulan(g);
  const berikutnya = g.bulan_terbayar + g.jatuh_tempo_terlewat + 1;
  return (
    <article className="flex flex-col gap-4 rounded-3xl bg-background p-5 max-sm:gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <IkonGaris ikon={ikonJenis(g.jenis_barang)} />
        <div className="min-w-0 flex-1 basis-40">
          <h2 className="font-heading font-bold wrap-break-word">{g.nama_barang}</h2>
          <p className="text-xs whitespace-nowrap text-muted-foreground">{g.kode}</p>
        </div>
        <LencanaGadai gadai={g} ambang={ambang} />
      </div>
      {g.status === 'gadai_aktif' ? (
        <>
          <div className="rounded-2xl bg-muted p-4 max-sm:rounded-[14px]">
            <p className="text-xs text-muted-foreground max-sm:font-medium">
              {g.jatuh_tempo_terlewat ? 'Tagihan bunga' : 'Bayar bunga bulan ini'}
            </p>
            <div className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3 max-sm:mt-1.5 max-sm:flex-col max-sm:gap-2">
              <p className="font-heading text-2xl font-bold max-sm:text-[22px] max-sm:leading-7">
                {formatRupiah(g.tagihan_bunga)}
              </p>
              <p
                className={cn(
                  'text-sm font-semibold',
                  l.label === 'Lancar'
                    ? undefined
                    : g.jatuh_tempo_terlewat
                      ? 'text-destructive'
                      : 'text-warning',
                )}
              >
                {g.jatuh_tempo_terlewat ? 'Terlewat sejak' : 'Jatuh tempo'}{' '}
                <span className="whitespace-nowrap">{formatTanggal(g.jatuh_tempo)}</span>
              </p>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-1.5 max-sm:gap-1" aria-hidden>
              {ruas.map(({ bulan, status }) => (
                <span key={bulan} className={cn('h-1.5 rounded-full', WARNA_BULAN[status].ruas)} />
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground max-sm:mt-1.5 max-sm:font-medium">
              Bulan ke-{berikutnya}, bisa ditebus kapan saja
            </p>
          </div>
          <div className="mt-auto grid grid-cols-2 gap-2.5">
            <Link to={`/anggota/gadai/${g.kode}`} state={{ daftar }} className={kelasAbu}>
              Lihat detail
            </Link>
            <TombolBayar gadai={g} />
          </div>
        </>
      ) : (
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="text-muted-foreground">
            {g.status === 'ditebus'
              ? `Ditebus ${formatTanggal(g.tanggal_tebus)}, ${formatRupiah(g.total_tebus)}`
              : g.status === 'dilelang'
                ? `Masuk lelang ${formatTanggal(g.tanggal_masuk_lelang)}`
                : `Terjual ${formatTanggal(g.tanggal_lelang)}`}
          </p>
          <Link
            to={`/anggota/gadai/${g.kode}`}
            state={{ daftar }}
            className={cn(kelasAbu, 'min-h-11')}
          >
            Lihat detail
          </Link>
        </div>
      )}
    </article>
  );
}

export function GadaiSayaPage() {
  useJudul('Gadai Saya', 'Barang yang Anda gadaikan');
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState(null);
  const [params, setParams] = useSearchParams();
  const tab = TAB.some(([k]) => k === params.get('tab')) ? params.get('tab') : 'gadai_aktif';
  const halamanUrl = halamanDariUrl(params.get('hal'), Number.MAX_SAFE_INTEGER);
  const refDaftar = useRef(null);

  useEffect(() => {
    ambilGadaiSaya()
      .then(setData)
      .catch((err) => setGalat(err.message));
  }, []);

  const per = (k) => data.transaksi.filter((g) => (STATUS_TAB[k] ?? [k]).includes(g.status));
  const tampil = data && per(tab);
  const halamanTerakhir = tampil && jumlahHalaman(tampil.length);
  const halaman = Math.min(halamanUrl, halamanTerakhir ?? 1);
  // ?hal= melewati halaman terakhir → halaman terakhir.
  useEffect(() => {
    if (halamanTerakhir && halamanUrl > halamanTerakhir) {
      const p = new URLSearchParams(params);
      if (halamanTerakhir > 1) p.set('hal', String(halamanTerakhir));
      else p.delete('hal');
      setParams(p, { replace: true });
    }
  }, [halamanUrl, halamanTerakhir, params, setParams]);

  const gantiTab = (k) => {
    const p = new URLSearchParams(params);
    if (k === 'gadai_aktif') p.delete('tab');
    else p.set('tab', k);
    p.delete('hal');
    setParams(p, { replace: true });
  };
  const gantiHalaman = (n) => {
    const p = new URLSearchParams(params);
    if (n > 1) p.set('hal', String(n));
    else p.delete('hal');
    setParams(p, { replace: true });
    refDaftar.current?.scrollIntoView({ block: 'start' });
  };

  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!data) return <p className="text-muted-foreground">Memuat gadai…</p>;

  const barisHalaman = tampil.slice((halaman - 1) * PER_HALAMAN, halaman * PER_HALAMAN);

  // Tab Aktif kosong: Hero halaman kosong menggantikan banner (aturan design system).
  const kosongAktif = tab === 'gadai_aktif' && !tampil.length;

  return (
    <section className="space-y-4 max-sm:space-y-5">
      {!kosongAktif && (
        <BannerHalaman
          nada="lime"
          label="Gadai Saya"
          judul="Barang Anda tersimpan aman di brankas koperasi"
          deskripsi="Bayar bunga tiap bulan atau tebus kapan saja sebelum jatuh tempo."
          diorama="banner-gadai"
          tombol={{ label: 'Lihat ketentuan', to: '/anggota/profil?panduan=1' }}
        />
      )}
      <div
        role="tablist"
        aria-label="Saring status"
        className={cn(
          'inline-flex max-w-full gap-1 overflow-x-auto rounded-full bg-background p-1',
          kelasBarTabPonsel,
          'max-sm:rounded-full',
        )}
      >
        {TAB.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => tab !== k && gantiTab(k)}
            className={cn(
              'inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-medium',
              tab === k
                ? 'bg-secondary font-semibold text-white'
                : 'text-muted-foreground hover:bg-muted',
            )}
          >
            {label}
            {per(k).length > 0 && (
              <span
                className={cn(
                  'rounded-full px-1.5 text-xs font-semibold',
                  tab === k ? 'bg-primary text-secondary' : 'bg-muted text-foreground',
                )}
              >
                {per(k).length}
              </span>
            )}
          </button>
        ))}
      </div>

      {kosongAktif ? (
        <div className="rounded-3xl bg-background">
          <Kosong
            hero="hero-kosong-gadai"
            judul="Belum ada gadai aktif"
            teks="Barang yang sudah diterima koperasi akan tampil di sini, lengkap dengan jadwal bunganya."
            aksi={
              <Link to="/anggota/ajukan/cek" className={kelasLime}>
                Cek barang & estimasi
              </Link>
            }
          />
        </div>
      ) : (
        !tampil.length && (
          <p className="rounded-3xl bg-background py-14 text-center text-sm text-muted-foreground">
            Tidak ada gadai dengan status ini.
          </p>
        )
      )}
      <div ref={refDaftar} className="grid scroll-mt-4 gap-4 xl:grid-cols-2">
        {barisHalaman.map((g) => (
          <KartuGadai key={g.kode} g={g} ambang={data.ambang_hari} daftar={params.toString()} />
        ))}
      </div>
      {tampil.length > 0 && (
        <div className="rounded-3xl bg-background px-4 py-3">
          <Paginasi
            halaman={halaman}
            jumlah={tampil.length}
            onGanti={gantiHalaman}
            satuan="gadai"
            label="Halaman gadai"
          />
        </div>
      )}

      <p className="flex items-start gap-2 px-1 text-sm text-muted-foreground">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
        {INFO_BAYAR}
      </p>
    </section>
  );
}
