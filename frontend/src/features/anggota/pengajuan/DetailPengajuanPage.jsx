import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, ChevronLeft, FileText, Image } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { ambilDetailPengajuan } from '@/api/pengajuan';
import { formatRupiah, formatTanggal, formatTanggalJam } from '@/lib/format';
import { ALAMAT_KANTOR, JAM_KANTOR } from '@/lib/kantor';
import { cn } from '@/lib/utils';
import { useJudul } from '../useJudul';
import { ModalBatalkan } from './ModalBatalkan';
import { LencanaStatus } from './PengajuanSayaPage';
import { STATUS, tautanAjukanUlang } from './status';

/**
 * A09 Detail Pengajuan: data & snapshot acuan, linimasa status, petunjuk datang (FR-35, FR-04c).
 * Modul: anggota · Penanggung jawab: Hafizh
 * Angka acuan diambil dari snapshot saat diajukan (BR-16), bukan katalog terbaru.
 *
 * TODO(konfirmasi tim): kotak "Catatan dari Pengurus" di Figma belum punya kolom di database;
 * sementara alasan tolak ditampilkan di linimasa.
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
              ? `${formatTanggalJam(p.ditinjau_pada)} · ${p.alasan_tolak ?? ''}`
              : 'Dibatalkan oleh Anda',
          selesai: true,
          gagal: true,
        }
      : {
          judul: 'Diterima',
          ket: p.diterima_pada
            ? `${formatTanggalJam(p.diterima_pada)} · oleh Pengurus`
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
            ? `${p.transaksi.kode} dibuat · Gadai Aktif`
            : 'Barang ditinjau · GD dibuat · Gadai Aktif',
          selesai: p.status === 'selesai',
        },
  ].filter(Boolean);

  return (
    <ol className="space-y-4">
      {langkah.map((l, i) => (
        <li key={l.judul} className="flex gap-3">
          <span
            className={cn(
              'flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
              l.gagal
                ? 'bg-destructive text-white'
                : l.selesai
                  ? 'bg-success text-white'
                  : 'bg-muted text-muted-foreground',
            )}
          >
            {l.selesai && !l.gagal ? <Check className="size-3.5" aria-hidden /> : i + 1}
          </span>
          <div>
            <p className={cn('text-sm font-semibold', !l.selesai && 'text-muted-foreground')}>
              {l.judul}
            </p>
            <p className="text-xs text-muted-foreground">{l.ket}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function DetailPengajuanPage() {
  const { kode } = useParams();
  const navigate = useNavigate();
  const [p, setP] = useState(null);
  const [galat, setGalat] = useState(null);
  const [batal, setBatal] = useState(false);
  const [sekarang] = useState(() => Date.now()); // waktu buka halaman, cukup untuk hitung hari
  useJudul('Detail Pengajuan', p ? `${p.kode} · ${p.nama_barang}` : kode);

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
    ['Jenis', `${p.jenis} (${p.persen}%)`],
    [
      'Merek · tahun',
      [p.merek, p.tahun_barang, `${p.jumlah.toLocaleString('id-ID')} ${satuan}`]
        .filter(Boolean)
        .join(' · '),
    ],
    ['Deskripsi', p.deskripsi],
    null,
    [
      'Harga acuan saat diajukan',
      `${formatRupiah(p.nilai_acuan)}${satuan === 'gram' ? ' / gram' : ''}`,
    ],
    ['Min – maks pinjaman', rentang(p.pinjaman_min, p.pinjaman_maks)],
    ['Pinjaman diminta', formatRupiah(p.pinjaman_diminta)],
  ];

  return (
    <section className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3 rounded-3xl bg-background p-4">
          <Button
            variant="outline"
            className="min-h-9 rounded-full px-3"
            onClick={() => navigate('/anggota/pengajuan')}
          >
            <ChevronLeft className="size-4" aria-hidden /> Kembali
          </Button>
          <div className="flex-1">
            <p className="font-heading font-bold">{p.kode}</p>
            <p className="text-xs text-muted-foreground">
              Diajukan {formatTanggalJam(p.diajukan_pada)}
            </p>
          </div>
          <LencanaStatus status={p.status} />
        </div>

        <div className="rounded-3xl bg-background p-5">
          <h2 className="font-bold">Data & foto barang</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {Array.from({ length: p.berkas.foto }, (_, i) => (
              <span
                key={i}
                className="flex size-20 flex-col items-center justify-center gap-1 rounded-xl bg-success/10 text-xs"
              >
                <Image className="size-5 text-success" aria-hidden /> Foto {i + 1}
              </span>
            ))}
            {p.berkas.dokumen > 0 && (
              <span className="flex size-20 flex-col items-center justify-center gap-1 rounded-xl bg-success/10 text-xs">
                <FileText className="size-5 text-success" aria-hidden /> Dokumen
                {p.berkas.dokumen > 1 ? ` (${p.berkas.dokumen})` : ''}
              </span>
            )}
          </div>
          <dl className="mt-4 space-y-3 text-sm">
            {baris.map((b, i) =>
              b ? (
                <div key={b[0]} className="flex justify-between gap-6">
                  <dt className="shrink-0 text-muted-foreground">{b[0]}</dt>
                  <dd className="text-right font-semibold">{b[1]}</dd>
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

      <aside className="space-y-4">
        <div className="rounded-3xl bg-background p-5">
          <h2 className="mb-4 font-bold">Linimasa status</h2>
          <Linimasa p={p} />
        </div>

        {p.status === 'diterima' && (
          <div className="rounded-3xl bg-secondary p-5 text-white">
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold text-primary">
                Datang sebelum {formatTanggal(p.batas_kedatangan)}
              </p>
              <span className="rounded-full bg-primary/15 px-2.5 py-1 text-xs font-semibold text-primary">
                {sisaHari} hari lagi
              </span>
            </div>
            <ol className="mt-4 list-decimal space-y-2 pl-4 text-sm text-white/85">
              <li>Bawa {p.jenis.toLowerCase()} beserta dokumen & KTP asli</li>
              <li>Sebutkan nomor {p.kode} ke petugas</li>
              <li>
                {ALAMAT_KANTOR} · {JAM_KANTOR}
              </li>
            </ol>
          </div>
        )}

        {p.status === 'diajukan' && (
          <div className="space-y-3 rounded-3xl bg-background p-5 text-sm">
            <p className="text-muted-foreground">Batalkan hanya bisa saat status Diajukan.</p>
            <Button
              variant="ghost"
              className="w-full rounded-full bg-destructive/10 text-destructive"
              onClick={() => setBatal(true)}
            >
              Batalkan pengajuan
            </Button>
          </div>
        )}

        {p.status === 'kedaluwarsa' && (
          <Button className="w-full rounded-full" onClick={() => navigate(tautanAjukanUlang(p))}>
            Ajukan ulang
          </Button>
        )}
      </aside>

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
