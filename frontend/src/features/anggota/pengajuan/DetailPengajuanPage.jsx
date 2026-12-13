import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Check, ChevronLeft, Clock, MessageSquare, X } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { ambilDetailPengajuan } from '@/api/pengajuan';
import { formatPersen, formatRupiah, formatTanggal, formatTanggalJam } from '@/lib/format';
import { ALAMAT_KANTOR, JAM_KANTOR } from '@/lib/kantor';
import { cn } from '@/lib/utils';
import { KembaliPonsel, kelasAbu, kelasUtama } from '../Alur';
import { useJudul } from '../useJudul';
import { BerkasBarang } from './BerkasBarang';
import { ModalBatalkan } from './ModalBatalkan';
import { LencanaStatus } from './PengajuanSayaPage';
import { STATUS, tautanAjukanUlang } from './status';

/**
 * A09 Detail Pengajuan: data & snapshot acuan, linimasa status, petunjuk datang (FR-35, FR-04c).
 * Modul: anggota, penanggung jawab: Hafizh.
 * Angka acuan diambil dari snapshot saat diajukan (BR-16), bukan katalog terbaru.
 *
 * Alasan tolak tampil sebagai kotak "Alasan penolakan" di atas dan juga di linimasa.
 */

const juta = (n) => `${(n / 1_000_000).toLocaleString('id-ID', { maximumFractionDigits: 2 })} jt`;

/** Rentang pinjaman; di bawah 1 juta ditulis lengkap supaya tidak jadi "0,18 jt". */
const rentang = (min, maks) =>
  min < 1_000_000
    ? `${formatRupiah(min)} – ${formatRupiah(maks)}`
    : `Rp ${juta(min)} – ${juta(maks)}`;

/** Linimasa: Diajukan → Diterima → Selesai, atau cabang akhir (ditolak/dibatalkan/kedaluwarsa). */
function Linimasa({ p }) {
  const cabang = ['ditolak', 'dibatalkan', 'kedaluwarsa'].includes(p.status);
  const langkah = [
    { judul: 'Diajukan', ket: formatTanggalJam(p.diajukan_pada), selesai: true },
    cabang && p.status !== 'kedaluwarsa'
      ? {
          judul: STATUS[p.status].label,
          ket:
            p.status === 'ditolak'
              ? `${formatTanggalJam(p.ditinjau_pada)}, ${p.alasan_tolak ?? ''}`
              : 'Dibatalkan oleh Anda',
          selesai: true,
          gagal: true,
        }
      : {
          judul: 'Diterima',
          ket: p.diterima_pada
            ? `${formatTanggalJam(p.diterima_pada)}, oleh Pengurus`
            : 'Menunggu tinjauan Pengurus',
          selesai: !!p.diterima_pada,
        },
    p.status === 'kedaluwarsa'
      ? {
          judul: 'Kedaluwarsa',
          ket: 'Barang tidak dibawa sebelum batas',
          selesai: true,
          gagal: true,
        }
      : !cabang && {
          judul: 'Selesai',
          ket: p.transaksi
            ? `${p.transaksi.kode} dibuat, Gadai Aktif`
            : 'Barang ditinjau, GD dibuat, Gadai Aktif',
          selesai: p.status === 'selesai',
        },
  ].filter(Boolean);

  return (
    <ol className="space-y-3">
      {langkah.map((l) => (
        <li key={l.judul} className="flex gap-3">
          <span
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-full',
              l.gagal
                ? 'bg-destructive/10 text-destructive'
                : l.selesai
                  ? 'bg-success/10 text-success'
                  : 'bg-muted text-muted-foreground',
            )}
          >
            {l.gagal ? (
              <X className="size-4" aria-hidden />
            ) : l.selesai ? (
              <Check className="size-4" aria-hidden />
            ) : (
              <Clock className="size-4" aria-hidden />
            )}
          </span>
          <div className="min-w-0">
            <p className={cn('text-sm font-semibold', !l.selesai && 'text-muted-foreground')}>
              {l.judul}
            </p>
            <p className="text-xs wrap-break-word text-muted-foreground">{l.ket}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function DetailPengajuanPage() {
  const { kode } = useParams();
  // Kembali ke tab & halaman daftar asal (dibawa dari Pengajuan Saya).
  const { state } = useLocation();
  const navigate = useNavigate();
  const [p, setP] = useState(null);
  const [galat, setGalat] = useState(null);
  const [batal, setBatal] = useState(false);
  const [sekarang] = useState(() => Date.now()); // waktu buka halaman, cukup untuk hitung hari
  useJudul('Detail Pengajuan', p ? `${p.kode}, ${p.nama_barang}` : kode);

  const muat = useCallback(() => {
    ambilDetailPengajuan(kode)
      .then(setP)
      .catch((err) => setGalat(err.message));
  }, [kode]);
  useEffect(muat, [muat]);

  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!p) return <p className="text-muted-foreground">Memuat pengajuan…</p>;

  const satuan = p.satuan === 'gram' ? 'gram' : 'unit';
  const sisaHari = p.batas_kedatangan
    ? Math.max(0, Math.ceil((new Date(p.batas_kedatangan) - sekarang) / 86_400_000))
    : 0;
  const baris = [
    ['Jenis', `${p.jenis} (${formatPersen(p.persen)})`],
    [
      'Merek & tahun',
      [p.merek, p.tahun_barang, `${p.jumlah.toLocaleString('id-ID')} ${satuan}`]
        .filter(Boolean)
        .join(', '),
    ],
    ['Deskripsi', p.deskripsi],
    null,
    [
      'Harga acuan saat diajukan',
      `${formatRupiah(p.nilai_acuan)}${satuan === 'gram' ? ' / gram' : ''}`,
    ],
    ['Min – maks pinjaman', rentang(p.pinjaman_min, p.pinjaman_maks)],
    ['Pinjaman diminta', formatRupiah(p.pinjaman_diminta), 'font-semibold'],
  ];

  return (
    <section className="space-y-4">
      {/* Sama dengan tautan desktop: kembali ke tab & halaman daftar asal. */}
      <KembaliPonsel
        kembali={{ pathname: '/anggota/pengajuan', search: state?.daftar ?? '' }}
        label="Kembali ke Pengajuan Saya"
      />
      <Link
        to={{ pathname: '/anggota/pengajuan', search: state?.daftar ?? '' }}
        className="inline-flex min-h-11 items-center gap-2 rounded-full bg-background px-5 text-sm font-semibold hover:bg-background/70 max-sm:hidden"
      >
        <ChevronLeft className="size-4" aria-hidden /> Pengajuan Saya
      </Link>

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="space-y-4 rounded-3xl bg-background p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold">Status pengajuan</h2>
            <LencanaStatus status={p.status} />
          </div>

          {p.status === 'diterima' && (
            <p className="flex gap-2.5 rounded-2xl bg-[#fef4e2] p-4 text-sm">
              <Clock className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
              <span>
                Bawa {p.jenis.toLowerCase()} beserta dokumen & KTP asli ke kantor sebelum{' '}
                <span className="font-semibold">{formatTanggal(p.batas_kedatangan)}</span> (
                {sisaHari} hari lagi). Sebutkan {p.kode} ke petugas. {ALAMAT_KANTOR}. {JAM_KANTOR}
              </span>
            </p>
          )}
          {p.status === 'ditolak' && p.alasan_tolak && (
            <div className="rounded-2xl bg-destructive/10 p-4 text-sm">
              <p className="text-xs font-semibold text-destructive">Alasan penolakan</p>
              <p className="mt-1 font-semibold wrap-break-word">{p.alasan_tolak}</p>
            </div>
          )}

          <Linimasa p={p} />

          <div className="flex flex-wrap gap-3">
            <Link to="/anggota/asisten" className={kelasAbu}>
              <MessageSquare className="size-4" aria-hidden /> Tanya asisten
            </Link>
            {p.status === 'diajukan' && (
              <button
                type="button"
                onClick={() => setBatal(true)}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-destructive/10 px-6 text-sm font-semibold text-destructive hover:bg-destructive/15"
              >
                Batalkan pengajuan
              </button>
            )}
            {p.status === 'kedaluwarsa' && (
              <button
                type="button"
                onClick={() => navigate(tautanAjukanUlang(p))}
                className={kelasUtama}
              >
                Ajukan ulang
              </button>
            )}
          </div>
        </div>

        <div className="rounded-3xl bg-background p-5 sm:p-6">
          <h2 className="font-bold">Data & foto barang</h2>
          <BerkasBarang kode={p.kode} foto={p.berkas.foto} dokumen={p.berkas.dokumen} />
          <dl className="mt-4 space-y-3 text-sm">
            {baris.map((b, i) =>
              b ? (
                <div key={b[0]} className="flex justify-between gap-6">
                  <dt className="text-muted-foreground">{b[0]}</dt>
                  <dd className={cn('text-right wrap-break-word', b[2])}>{b[1]}</dd>
                </div>
              ) : (
                <hr key={i} className="border-border" />
              ),
            )}
          </dl>
          {p.sumber_acuan !== 'tepat' && (
            <p className="mt-3 text-xs text-muted-foreground">
              Harga acuan{' '}
              {p.sumber_acuan === 'merek' ? 'memakai nilai merek' : 'dari tahun terdekat'}; Pengurus
              akan mengecek ulang.
            </p>
          )}
        </div>
      </div>

      {batal && (
        <ModalBatalkan
          pengajuan={p}
          onTutup={() => setBatal(false)}
          onBerhasil={() => {
            setBatal(false);
            muat();
          }}
        />
      )}
    </section>
  );
}
