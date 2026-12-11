import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ambilBuktiSaya, ambilDetailGadai } from '@/api/gadai';
import { formatPersen, formatRupiah, formatTanggal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { TombolDokumen } from '../TombolDokumen';
import { useJudul } from '../useJudul';
import { LencanaGadai, TombolBayar } from './GadaiSayaPage';
import { RiwayatBukti } from './RiwayatBukti';
import { TeksUtuh } from '../TeksUtuh';
import { WARNA_BULAN, rincianTebus, teksBulan } from './status';

const TOMBOL_DOKUMEN =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-border px-4 text-sm font-semibold hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60';

/**
 * A11 Detail Gadai: data pinjaman, biaya tebus, jadwal bunga, riwayat bayar & bukti (FR-39, FR-14, FR-49, BR-05).
 * Modul: anggota · Penanggung jawab: Hafizh
 * TODO(konfirmasi tim): tanggal "Batas lelang" di Figma menunggu kepastian aturannya.
 */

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

export function DetailGadaiPage() {
  const { kode } = useParams();
  const navigate = useNavigate();
  const [g, setG] = useState(null);
  const [bukti, setBukti] = useState([]);
  const [galat, setGalat] = useState(null);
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

  const aktif = g.status === 'gadai_aktif';
  const baris = [
    ['Barang', `${g.nama_barang} (${g.jenis})`],
    ['Nomor gadai', g.kode],
    ['Jumlah', `${g.jumlah.toLocaleString('id-ID')} ${g.satuan}`],
    ['Pokok pinjaman', formatRupiah(g.pinjaman)],
    [`Bunga per bulan (${formatPersen(g.bunga_persen)})`, formatRupiah(g.bunga_per_bulan)],
    aktif && ['Jatuh tempo', formatTanggal(g.jatuh_tempo)],
    aktif && ['Bunga belum dibayar', formatRupiah(g.tagihan_bunga)],
    g.tanggal_tebus && ['Ditebus', formatTanggal(g.tanggal_tebus)],
    g.tanggal_tebus && ['Total tebus', formatRupiah(g.total_tebus)],
    g.tanggal_lelang && ['Dilelang', formatTanggal(g.tanggal_lelang)],
  ].filter(Boolean);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-3xl bg-background p-4">
        <Button
          variant="outline"
          className="min-h-9 rounded-full px-3"
          onClick={() => navigate('/anggota/gadai')}
        >
          <ChevronLeft className="size-4" aria-hidden /> Kembali
        </Button>
        <div className="min-w-0 flex-1 basis-48">
          <p className="font-heading font-bold">{g.nama_barang}</p>
          <p className="text-xs text-muted-foreground">
            <TeksUtuh>{`${g.kode}, digadaikan ${formatTanggal(g.tanggal_gadai)}`}</TeksUtuh>
          </p>
        </div>
        <LencanaGadai gadai={g} ambang={g.ambang_hari} />
      </div>

      <div className={cn('grid gap-4', aktif && 'lg:grid-cols-[1fr_340px]')}>
        <div className="rounded-3xl bg-background p-5">
          <h2 className="font-bold">Barang & pinjaman</h2>
          <dl className="mt-4 space-y-3 text-sm">
            {baris.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-6">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="text-right font-semibold">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 flex flex-wrap gap-2">
            <TombolDokumen kode={g.kode} jenis="surat-gadai" className={TOMBOL_DOKUMEN}>
              Surat gadai
            </TombolDokumen>
            {g.tanggal_tebus && (
              <TombolDokumen kode={g.kode} jenis="kuitansi-tebus" className={TOMBOL_DOKUMEN}>
                Kuitansi tebus
              </TombolDokumen>
            )}
          </div>
        </div>

        {aktif && (
          <aside className="rounded-3xl bg-secondary p-5 text-white">
            <p className="text-sm text-white/70">Biaya tebus hari ini</p>
            <p className="font-heading text-2xl font-bold text-primary">
              {formatRupiah(g.biaya_tebus)}
            </p>
            <p className="text-xs text-white/70">{rincianTebus(g)}</p>
            <p className="mt-5 text-sm font-bold">Cara menebus</p>
            <ol className="mt-2 list-decimal space-y-2 pl-4 text-sm text-white/85">
              <li>Bayar sekaligus sebesar biaya tebus, tunai di kantor atau lewat transfer</li>
              <li>Datang sendiri ke kantor koperasi, tidak bisa diwakilkan</li>
              <li>Sebutkan nomor {g.kode}, barang bisa diambil di hari yang sama</li>
            </ol>
            <div className="mt-5 grid">
              <TombolBayar gadai={g} />
            </div>
          </aside>
        )}
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="rounded-3xl bg-background p-5">
          <h2 className="font-bold">Jadwal bunga per bulan</h2>
          {!g.jadwal.length && (
            <p className="mt-4 text-sm text-muted-foreground">Tidak ada bunga yang tercatat.</p>
          )}
          <ol className="mt-4 space-y-2 text-sm">
            {g.jadwal.map((j) => (
              <li
                key={j.bulan}
                className={cn(
                  'flex items-center gap-3 rounded-xl px-3 py-2',
                  j.status === 'berikutnya' && 'bg-warning/10',
                  j.status === 'terlewat' && 'bg-destructive/10',
                )}
              >
                <span
                  className={cn('size-2 shrink-0 rounded-full', WARNA_BULAN[j.status].ruas)}
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">
                    Bulan {j.bulan},{' '}
                    <span className="whitespace-nowrap">{formatTanggal(j.jatuh_tempo)}</span>
                  </span>
                  <span className={cn('block text-xs', WARNA_BULAN[j.status].teks)}>
                    <TeksUtuh>{keteranganJadwal(j, g)}</TeksUtuh>
                  </span>
                </span>
                <span className="font-semibold whitespace-nowrap">
                  {formatRupiah(g.bunga_per_bulan)}
                </span>
              </li>
            ))}
          </ol>
        </div>

        <div className="rounded-3xl bg-background p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-bold">Riwayat pembayaran</h2>
            <p className="text-sm text-muted-foreground">
              Total bunga terbayar{' '}
              <span className="font-semibold text-foreground">
                {formatRupiah(
                  g.riwayat.filter((b) => b.status !== 'batal').reduce((n, b) => n + b.nominal, 0),
                )}
              </span>
            </p>
          </div>
          {!g.riwayat.length && (
            <p className="mt-4 text-sm text-muted-foreground">Belum ada pembayaran bunga.</p>
          )}
          <ul className="mt-2 divide-y divide-border text-sm">
            {g.riwayat.map((b) => (
              <li key={b.kode_kuitansi} className="flex items-center justify-between gap-3 py-3">
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold">
                    <span className="whitespace-nowrap">Bunga bulan ke-{teksBulan(b)}</span>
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
                  {b.status === 'batal' && (
                    <span className="block text-xs wrap-break-word text-destructive">
                      Dibatalkan pengurus{b.alasan_batal ? `: ${b.alasan_batal}` : ''}. Bulan ini
                      dihitung belum dibayar.
                    </span>
                  )}
                </span>
                <span
                  className={cn(
                    'font-semibold whitespace-nowrap',
                    b.status === 'batal' && 'text-muted-foreground line-through',
                  )}
                >
                  {formatRupiah(b.nominal)}
                </span>
                <TombolDokumen
                  kode={g.kode}
                  jenis="kuitansi-bayar"
                  kuitansi={b.kode_kuitansi}
                  label={`Cetak / Unduh kuitansi ${b.kode_kuitansi}`}
                  className="inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-border focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
                />
              </li>
            ))}
          </ul>
          <h2 className="mt-6 font-bold">Status bukti transfer</h2>
          <RiwayatBukti bukti={bukti} />
        </div>
      </div>
    </section>
  );
}
