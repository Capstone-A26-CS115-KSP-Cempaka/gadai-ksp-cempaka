import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Check, ChevronLeft, FileText, Printer, ReceiptText } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { ambilBuktiSaya, ambilDetailGadai } from '@/api/gadai';
import { Merek } from '@/components/layout/Merek';
import { formatPersen, formatRupiah, formatTanggal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { KembaliPonsel, kelasBarTabPonsel, kelasTabPonsel } from '../Alur';
import { TombolDokumen } from '../TombolDokumen';
import { useJudul } from '../useJudul';
import { LencanaGadai, TombolBayar } from './GadaiSayaPage';
import { RiwayatBukti } from './RiwayatBukti';
import { TeksUtuh } from '../TeksUtuh';
import { rincianTebus, teksBulan } from './status';

/**
 * Detail Gadai 3 tab: ringkasan, jadwal bunga, riwayat pembayaran (FR-39, FR-14, FR-49, BR-05).
 * Modul: anggota, penanggung jawab: Hafizh.
 * TODO(konfirmasi tim): tanggal "Batas lelang" menunggu kepastian aturannya.
 */

const TAB = ['Ringkasan', 'Jadwal bunga', 'Riwayat pembayaran'];
const TOMBOL_DOKUMEN =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-border px-4 text-sm font-semibold hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60';

/** Warna chip jadwal per status bulan. */
const CHIP_JADWAL = {
  dibayar: 'bg-success/10 text-success',
  berikutnya: 'bg-warning/10 text-warning',
  terlewat: 'bg-destructive/10 text-destructive',
  akan_datang: 'text-muted-foreground',
};

function keteranganJadwal(j, g) {
  if (j.status === 'dibayar') return `Dibayar, ${j.kode_kuitansi}`;
  if (j.status === 'terlewat') return 'Belum dibayar, jatuh tempo terlewat';
  if (j.status === 'akan_datang') return 'Akan datang';
  // Saat ada bulan terlewat, hari_ke_jatuh_tempo menunjuk bulan terlewat itu, bukan bulan ini.
  if (g.jatuh_tempo_terlewat) return 'Belum dibayar, bulan berjalan';
  return g.hari_ke_jatuh_tempo
    ? `Belum dibayar, ${g.hari_ke_jatuh_tempo} hari lagi`
    : 'Belum dibayar, jatuh tempo hari ini';
}

function Chip({ kelas, children }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold',
        kelas,
      )}
    >
      <span className="size-1.5 shrink-0 rounded-full bg-current" aria-hidden />
      <TeksUtuh>{children}</TeksUtuh>
    </span>
  );
}

function Baris({ label, children, kelas }) {
  return (
    <div className="flex justify-between gap-6">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={cn('text-right', kelas)}>{children}</dd>
    </div>
  );
}

function TabRingkasan({ g }) {
  const aktif = g.status === 'gadai_aktif';
  const baris = [
    ['Barang', `${g.nama_barang} (${g.jenis})`],
    ['Nomor gadai', g.kode],
    ['Jumlah', `${g.jumlah.toLocaleString('id-ID')} ${g.satuan}`],
    ['Pokok pinjaman', formatRupiah(g.pinjaman)],
    [`Bunga per bulan (${formatPersen(g.bunga_persen)})`, formatRupiah(g.bunga_per_bulan)],
    ['Digadaikan', formatTanggal(g.tanggal_gadai)],
    aktif && ['Jatuh tempo', formatTanggal(g.jatuh_tempo)],
    aktif && ['Bunga belum dibayar', formatRupiah(g.tagihan_bunga)],
    g.tanggal_tebus && ['Ditebus', formatTanggal(g.tanggal_tebus)],
    g.tanggal_tebus && ['Total tebus', formatRupiah(g.total_tebus)],
    g.tanggal_masuk_lelang && ['Masuk lelang', formatTanggal(g.tanggal_masuk_lelang)],
    g.tanggal_lelang && ['Terjual', formatTanggal(g.tanggal_lelang)],
  ].filter(Boolean);

  return (
    <div className={cn('grid items-start gap-4', aktif && 'lg:grid-cols-[minmax(0,1fr)_18rem]')}>
      <div className="rounded-3xl bg-background p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold">Barang & pinjaman</h2>
          <LencanaGadai gadai={g} ambang={g.ambang_hari} />
        </div>
        <dl className="mt-4 space-y-3 text-sm">
          {baris.map(([k, v]) => (
            <Baris key={k} label={k}>
              {v}
            </Baris>
          ))}
        </dl>
        <div className="mt-5 flex flex-wrap gap-2">
          <TombolDokumen kode={g.kode} jenis="surat-gadai" className={TOMBOL_DOKUMEN}>
            <FileText className="size-4" aria-hidden /> Surat gadai
          </TombolDokumen>
          {g.tanggal_tebus && (
            <TombolDokumen kode={g.kode} jenis="kuitansi-tebus" className={TOMBOL_DOKUMEN}>
              <ReceiptText className="size-4" aria-hidden /> Kuitansi tebus
            </TombolDokumen>
          )}
        </div>
      </div>

      {aktif && (
        <div className="space-y-4">
          <aside className="rounded-3xl bg-secondary p-5 text-white">
            <p className="text-xs text-white/70">Biaya tebus hari ini</p>
            <p className="mt-1 font-heading text-2xl font-bold text-primary">
              {formatRupiah(g.biaya_tebus)}
            </p>
            <p className="mt-1 text-xs text-white/70">{rincianTebus(g)}</p>
            <div className="mt-4 grid">
              <TombolBayar gadai={g} />
            </div>
          </aside>
          <div className="rounded-3xl bg-background p-5">
            <h2 className="font-sans text-sm font-bold">Cara menebus</h2>
            <ul className="mt-3 space-y-2.5 text-sm">
              {[
                'Bayar sekaligus sebesar biaya tebus, tunai di kantor atau lewat transfer',
                'Datang sendiri ke kantor koperasi, tidak bisa diwakilkan',
                `Sebutkan nomor ${g.kode}, barang bisa diambil di hari yang sama`,
              ].map((t) => (
                <li key={t} className="flex gap-2.5">
                  <Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
                  {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

function TabJadwal({ g }) {
  return (
    <div className="rounded-3xl bg-background p-4 sm:p-5">
      {!g.jadwal.length && (
        <p className="p-2 text-sm text-muted-foreground">Tidak ada bunga yang tercatat.</p>
      )}
      <ol className="space-y-2">
        {g.jadwal.map((j) => (
          <li
            key={j.bulan}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl bg-muted px-4 py-3 text-sm"
          >
            <span>
              <span className="block font-semibold">
                Bulan {j.bulan}, {formatRupiah(g.bunga_per_bulan)}
              </span>
              <span className="block text-xs text-muted-foreground">
                Jatuh tempo {formatTanggal(j.jatuh_tempo)}
              </span>
            </span>
            <Chip kelas={CHIP_JADWAL[j.status]}>{keteranganJadwal(j, g)}</Chip>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Pratinjau kuitansi bunga yang dipilih; dokumen resminya tetap dari tombol cetak. */
function PratinjauKuitansi({ g, b }) {
  const batal = b.status === 'batal';
  return (
    <div className="space-y-3">
      <div className="overflow-hidden rounded-3xl bg-background">
        <div className="flex items-center justify-between gap-3 bg-secondary px-5 py-4">
          <Merek subjudul="Kuitansi pembayaran bunga" />
          <span
            className={cn(
              'rounded-lg border px-2.5 py-1 text-xs font-bold',
              batal ? 'border-destructive text-destructive' : 'border-primary text-primary',
            )}
          >
            {batal ? 'BATAL' : 'LUNAS'}
          </span>
        </div>
        <div className="space-y-4 p-5">
          <div className="rounded-2xl bg-[#e7f6ec] p-4">
            <p className="text-xs text-muted-foreground">Total dibayar</p>
            <p
              className={cn(
                'mt-1 font-heading text-2xl font-bold text-[#0b5d2a]',
                batal && 'line-through',
              )}
            >
              {formatRupiah(b.nominal)}
            </p>
          </div>
          <dl className="space-y-2.5 text-sm">
            <Baris label="No. kuitansi" kelas="font-semibold">
              {b.kode_kuitansi}
            </Baris>
            <Baris label="Tanggal">{formatTanggal(b.tanggal_bayar)}</Baris>
            <Baris label="Transaksi">{g.kode}</Baris>
            <Baris label="Barang">{g.nama_barang}</Baris>
          </dl>
          <dl className="space-y-2.5 border-t border-dashed border-border pt-4 text-sm">
            <Baris label={`Bunga bulan ke-${teksBulan(b)}`}>{formatRupiah(b.nominal)}</Baris>
            <Baris label="Metode">{b.metode === 'tunai' ? 'Tunai' : 'Transfer'}</Baris>
          </dl>
          {batal && (
            <p className="text-xs wrap-break-word text-destructive">
              Dibatalkan pengurus{b.alasan_batal ? `: ${b.alasan_batal}` : ''}. Bulan ini dihitung
              belum dibayar.
            </p>
          )}
        </div>
      </div>
      <TombolDokumen
        kode={g.kode}
        jenis="kuitansi-bayar"
        kuitansi={b.kode_kuitansi}
        className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
      >
        <Printer className="size-4" aria-hidden /> Cetak / Unduh kuitansi
      </TombolDokumen>
    </div>
  );
}

function TabRiwayat({ g, bukti }) {
  const [pilih, setPilih] = useState(g.riwayat[0]?.kode_kuitansi);
  const dipilih = g.riwayat.find((b) => b.kode_kuitansi === pilih);
  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="space-y-3 rounded-3xl bg-background p-4 sm:p-5">
        {!g.riwayat.length && (
          <p className="p-2 text-sm text-muted-foreground">Belum ada pembayaran bunga.</p>
        )}
        <ul className="space-y-2">
          {g.riwayat.map((b) => (
            <li key={b.kode_kuitansi}>
              <button
                type="button"
                aria-pressed={b.kode_kuitansi === pilih}
                onClick={() => setPilih(b.kode_kuitansi)}
                className={cn(
                  'flex w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left text-sm',
                  b.kode_kuitansi === pilih
                    ? 'border-success bg-[#e7f6ec]'
                    : 'border-transparent bg-muted hover:border-border',
                )}
              >
                <ReceiptText className="size-5 shrink-0 text-[#0b5d2a]" aria-hidden />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2 font-semibold">
                    Bunga bulan ke-{teksBulan(b)}
                    {b.status === 'batal' && (
                      <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-xs text-destructive">
                        Dibatalkan
                      </span>
                    )}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    <TeksUtuh>
                      {`${formatTanggal(b.tanggal_bayar)}, ${b.kode_kuitansi}, ${b.metode === 'tunai' ? 'Tunai' : 'Transfer'}`}
                    </TeksUtuh>
                  </span>
                </span>
                <span
                  className={cn(
                    'font-semibold whitespace-nowrap',
                    b.status === 'batal' && 'text-muted-foreground line-through',
                  )}
                >
                  {formatRupiah(b.nominal)}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <div className="rounded-2xl bg-muted p-4">
          <h2 className="font-sans text-xs font-semibold tracking-[0.6px] text-muted-foreground uppercase">
            Status bukti transfer
          </h2>
          <RiwayatBukti bukti={bukti} />
        </div>
      </div>
      {dipilih && <PratinjauKuitansi g={g} b={dipilih} />}
    </div>
  );
}

export function DetailGadaiPage() {
  const { kode } = useParams();
  // Kembali ke tab & halaman daftar asal (dibawa dari Gadai Saya).
  const { state } = useLocation();
  const [g, setG] = useState(null);
  const [bukti, setBukti] = useState([]);
  const [galat, setGalat] = useState(null);
  const [tab, setTab] = useState(0);
  useJudul('Detail Gadai', g ? `${g.kode}, ${g.nama_barang}` : kode);

  useEffect(() => {
    Promise.all([ambilDetailGadai(kode), ambilBuktiSaya(kode)]).then(
      ([gadai, daftar]) => {
        setG(gadai);
        setBukti(daftar);
      },
      (err) => setGalat(err.message),
    );
  }, [kode]);

  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!g) return <p className="text-muted-foreground">Memuat gadai…</p>;

  return (
    <section className="space-y-4">
      {/* Sama dengan tautan desktop: kembali ke tab & halaman daftar asal. */}
      <KembaliPonsel
        kembali={{ pathname: '/anggota/gadai', search: state?.daftar ?? '' }}
        label="Kembali ke Gadai Saya"
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to={{ pathname: '/anggota/gadai', search: state?.daftar ?? '' }}
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-background px-5 text-sm font-semibold hover:bg-background/70 max-sm:hidden"
        >
          <ChevronLeft className="size-4" aria-hidden /> Gadai Saya
        </Link>
        <div
          role="tablist"
          aria-label="Bagian detail gadai"
          className={cn(
            'flex max-w-full gap-1 overflow-x-auto rounded-full bg-background p-1',
            kelasBarTabPonsel,
          )}
        >
          {TAB.map((t, i) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === i}
              onClick={() => setTab(i)}
              className={cn(
                'min-h-10 shrink-0 rounded-full px-4 text-sm whitespace-nowrap',
                kelasTabPonsel,
                tab === i
                  ? 'bg-secondary font-semibold text-white'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <div role="tabpanel" aria-label={TAB[tab]}>
        {tab === 0 && <TabRingkasan g={g} />}
        {tab === 1 && <TabJadwal g={g} />}
        {tab === 2 && <TabRiwayat g={g} bukti={bukti} />}
      </div>
    </section>
  );
}
