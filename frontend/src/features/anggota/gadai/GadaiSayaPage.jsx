import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Gem, Lock, Package } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { ambilGadaiSaya } from '@/api/gadai';
import { formatRupiah, formatTanggal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { potongHalaman } from '../halaman';
import { Paginasi } from '../Paginasi';
import { useJudul } from '../useJudul';
import { WARNA_BULAN, lencanaGadai, rincianTebus, ruasBulan } from './status';

/**
 * A10 Gadai Saya: daftar gadai milik anggota per status (FR-39, BR-05).
 * Modul: anggota · Penanggung jawab: Hafizh
 */

const TAB = [
  ['gadai_aktif', 'Aktif'],
  ['ditebus', 'Ditebus'],
  ['dilelang', 'Dilelang'],
];
const PER_HALAMAN = 10;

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

function Kotak({ judul, nilai }) {
  return (
    <div className="rounded-xl bg-muted p-3">
      <p className="text-xs text-muted-foreground">{judul}</p>
      <p className="font-heading font-bold">{nilai}</p>
    </div>
  );
}

/** Tombol menuju A15; berubah jadi penanda saat bukti masih menunggu (BR-24). */
export function TombolBayar({ gadai: g }) {
  return (
    <Link
      to={`/anggota/gadai/${g.kode}/bayar`}
      className={cn(
        'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full px-4 text-sm font-semibold',
        g.bukti_menunggu ? 'bg-warning/20 text-white' : 'bg-primary text-primary-foreground',
      )}
    >
      {g.bukti_menunggu ? 'Bukti menunggu verifikasi' : 'Bayar via transfer'}
    </Link>
  );
}

function TautanDetail({ kode, kelas }) {
  return (
    <Link
      to={`/anggota/gadai/${kode}`}
      className={cn(
        'inline-flex min-h-11 items-center gap-1 rounded-full px-4 text-sm font-semibold',
        kelas,
      )}
    >
      Lihat detail <ChevronRight className="size-4" aria-hidden />
    </Link>
  );
}

/** Bagian bawah kartu gadai yang masih aktif: bulan bunga, jatuh tempo, biaya tebus. */
function RincianAktif({ g }) {
  return (
    <>
      <div>
        <p className="mb-2 text-xs text-muted-foreground">Bulan bunga</p>
        <div className="grid grid-cols-4 gap-1.5">
          {ruasBulan(g).map(({ bulan, status }) => (
            <div key={bulan} className="min-w-0">
              <span className={cn('block h-1.5 rounded-full', WARNA_BULAN[status].ruas)} />
              <span className={cn('mt-1 block truncate text-xs', WARNA_BULAN[status].teks)}>
                {status === 'akan_datang' ? `Bulan ${bulan}` : WARNA_BULAN[status].label}
              </span>
            </div>
          ))}
        </div>
      </div>
      <p className="flex justify-between gap-3 text-sm">
        <span className="text-muted-foreground">
          {g.jatuh_tempo_terlewat ? 'Terlewat sejak' : 'Jatuh tempo berikutnya'}
        </span>
        <span className="text-right font-semibold whitespace-nowrap">
          {formatTanggal(g.jatuh_tempo)}
        </span>
      </p>
      <p className="flex justify-between gap-3 text-sm">
        <span className="text-muted-foreground">Tagihan bunga</span>
        <span className="font-semibold">{formatRupiah(g.tagihan_bunga)}</span>
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary p-4 text-white">
        <div>
          <p className="text-xs text-white/70">Biaya tebus hari ini</p>
          <p className="font-heading text-xl font-bold text-primary">
            {formatRupiah(g.biaya_tebus)}
          </p>
          <p className="text-xs text-white/70">{rincianTebus(g)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <TombolBayar gadai={g} />
          <TautanDetail kode={g.kode} kelas="bg-white/10 hover:bg-white/20" />
        </div>
      </div>
    </>
  );
}

function KartuGadai({ g, ambang }) {
  const Ikon = g.satuan === 'gram' ? Gem : Package;
  return (
    <article className="space-y-4 rounded-3xl bg-background p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted">
          <Ikon className="size-5 text-success" aria-hidden />
        </span>
        <div className="min-w-0 flex-1 basis-48">
          <h2 className="font-bold">{g.nama_barang}</h2>
          <p className="text-xs font-medium text-success">{g.kode}</p>
        </div>
        <LencanaGadai gadai={g} ambang={ambang} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Kotak judul="Pokok" nilai={formatRupiah(g.pinjaman)} />
        <Kotak judul="Bunga / bulan" nilai={formatRupiah(g.bunga_per_bulan)} />
      </div>
      {g.status === 'gadai_aktif' ? (
        <RincianAktif g={g} />
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="text-muted-foreground">
            {g.status === 'ditebus'
              ? `Ditebus ${formatTanggal(g.tanggal_tebus)}, ${formatRupiah(g.total_tebus)}`
              : `Dilelang ${formatTanggal(g.tanggal_lelang)}`}
          </p>
          <TautanDetail kode={g.kode} kelas="border border-border hover:bg-muted" />
        </div>
      )}
    </article>
  );
}

export function GadaiSayaPage() {
  useJudul('Gadai Saya', 'Barang yang Anda gadaikan');
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState(null);
  const [tab, setTab] = useState('gadai_aktif');
  const [halaman, setHalaman] = useState(1);

  useEffect(() => {
    ambilGadaiSaya()
      .then(setData)
      .catch((err) => setGalat(err.message));
  }, []);

  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!data) return <p className="text-muted-foreground">Memuat gadai…</p>;

  const per = (status) => data.transaksi.filter((g) => g.status === status);
  const tampil = per(tab);
  const potong = potongHalaman(tampil, halaman, PER_HALAMAN);

  return (
    <section className="space-y-4">
      <div
        role="tablist"
        aria-label="Saring status"
        className="inline-flex max-w-full gap-1 overflow-x-auto rounded-full bg-background p-1"
      >
        {TAB.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => {
              setTab(k);
              setHalaman(1);
            }}
            className={cn(
              'inline-flex min-h-9 shrink-0 items-center gap-2 rounded-full px-3 text-sm font-medium',
              tab === k ? 'bg-secondary text-white' : 'hover:bg-muted',
            )}
          >
            {label}
            <span
              className={cn(
                'rounded-full px-1.5 text-xs',
                tab === k ? 'bg-primary text-secondary' : 'bg-muted',
              )}
            >
              {per(k).length}
            </span>
          </button>
        ))}
      </div>

      {!tampil.length && (
        <p className="rounded-3xl bg-background py-14 text-center text-sm text-muted-foreground">
          {data.transaksi.length ? 'Tidak ada gadai dengan status ini.' : 'Anda belum punya gadai.'}
        </p>
      )}
      <div className="grid gap-4 xl:grid-cols-2">
        {potong.isi.map((g) => (
          <KartuGadai key={g.kode} g={g} ambang={data.ambang_hari} />
        ))}
      </div>
      <Paginasi halaman={potong.halaman} jumlah={potong.jumlah} onGanti={setHalaman} />

      <p className="flex items-center gap-2 rounded-xl bg-blue-50 p-3 text-sm">
        <Lock className="size-4 shrink-0 text-blue-600" aria-hidden />
        Bayar bunga atau tebus tunai di kantor, atau transfer ke rekening koperasi lalu unggah bukti
        di aplikasi. Pembayaran transfer tercatat setelah diverifikasi Pengurus.
      </p>
    </section>
  );
}
