import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock,
  Inbox,
  ReceiptText,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { tandaiDibaca, tandaiSemuaDibaca } from '@/api/notifikasi';
import { cn } from '@/lib/utils';
import { useJudul } from '../useJudul';
import { useNotifikasi } from './useNotifikasi';

/**
 * A05 Notifikasi: daftar per waktu, tab jenis, tandai dibaca, buka halaman terkait (FR-38).
 * Modul: anggota · Penanggung jawab: Hafizh
 */

const TAB = [
  ['semua', 'Semua'],
  ['pengajuan', 'Pengajuan'],
  ['gadai', 'Gadai'],
  ['pendaftaran', 'Pendaftaran'],
];
/** Awalan jenis menentukan tab; selain pengajuan & pendaftaran termasuk Gadai. */
const tabDari = ({ jenis }) =>
  ['pengajuan', 'pendaftaran'].find((t) => jenis.startsWith(`${t}_`)) ?? 'gadai';

/** Ikon & warna per jenis. */
function gaya({ jenis }) {
  if (jenis.endsWith('_ditolak')) return [CircleAlert, 'text-destructive'];
  if (jenis === 'pengajuan_kedaluwarsa') return [CircleAlert, 'text-muted-foreground'];
  if (jenis === 'jatuh_tempo') return [Clock, 'text-warning'];
  if (jenis === 'pengajuan_diterima') return [Inbox, 'text-violet-600'];
  if (['pembayaran_tercatat', 'bukti_diterima'].includes(jenis))
    return [ReceiptText, 'text-blue-600'];
  if (['gadai_aktif', 'gadai_ditebus', 'pendaftaran_diterima'].includes(jenis))
    return [CircleCheck, 'text-success'];
  return [Bell, 'text-muted-foreground'];
}

const hariWib = (d) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date(d));
const format = (opsi) => new Intl.DateTimeFormat('id-ID', { ...opsi, timeZone: 'Asia/Jakarta' });
const JAM = format({ hour: '2-digit', minute: '2-digit' });
const TANGGAL = format({ day: 'numeric', month: 'short' });
const LENGKAP = format({ dateStyle: 'long', timeStyle: 'short' });

/** Kelompok waktu menurut tanggal WIB. */
function kelompok(dibuat) {
  const selisih = Math.round(
    (Date.parse(hariWib(Date.now())) - Date.parse(hariWib(dibuat))) / 86_400_000,
  );
  if (selisih <= 0) return 'Hari ini';
  if (selisih === 1) return 'Kemarin';
  return selisih <= 7 ? 'Minggu ini' : 'Sebelumnya';
}

/** Satu notifikasi; klik menandai dibaca lalu membuka halaman terkait. */
function Baris({ n, onBuka }) {
  const [Ikon, warna] = gaya(n);
  const baru = ['Hari ini', 'Kemarin'].includes(kelompok(n.dibuat_pada));
  const waktu = new Date(n.dibuat_pada);
  return (
    <li>
      <button
        type="button"
        onClick={() => onBuka(n)}
        className={cn(
          'flex w-full items-start gap-3 rounded-2xl p-3 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:items-center sm:p-4',
          n.dibaca ? 'bg-muted hover:bg-border/60' : 'bg-success/10 hover:bg-success/15',
        )}
      >
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-background">
          <Ikon className={cn('size-5', warna)} aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold break-words">{n.judul}</span>
          <span className="block text-xs break-words text-muted-foreground sm:text-sm">
            {n.pesan}
          </span>
          <time
            dateTime={n.dibuat_pada}
            title={LENGKAP.format(waktu)}
            className="mt-1 block text-xs text-muted-foreground sm:hidden"
          >
            {(baru ? JAM : TANGGAL).format(waktu)}
          </time>
        </span>
        <span className="flex shrink-0 items-center gap-2 self-center text-xs text-muted-foreground">
          <time
            dateTime={n.dibuat_pada}
            title={LENGKAP.format(waktu)}
            className="hidden whitespace-nowrap sm:inline"
          >
            {(baru ? JAM : TANGGAL).format(waktu)}
          </time>
          {!n.dibaca && (
            <span className="size-2 rounded-full bg-destructive">
              <span className="sr-only">Belum dibaca</span>
            </span>
          )}
          <ChevronRight className="size-4" aria-hidden />
        </span>
      </button>
    </li>
  );
}

export function NotifikasiPage() {
  useJudul('Notifikasi', 'Kabar terbaru untuk Anda');
  const navigate = useNavigate();
  const { data, belumDibaca, galat, muat, tandaiLokal } = useNotifikasi();
  const [tab, setTab] = useState('semua');
  const [galatAksi, setGalatAksi] = useState(null);

  if (!data) {
    return galat ? (
      <Alert variant="error">{galat}</Alert>
    ) : (
      <p className="text-muted-foreground">Memuat notifikasi…</p>
    );
  }

  const buka = (n) => {
    if (!n.dibaca) {
      tandaiLokal(n.id);
      tandaiDibaca(n.id).catch(muat); // gagal: ambil ulang supaya lencana kembali benar
    }
    if (n.tautan) navigate(n.tautan);
  };
  const semuaDibaca = async () => {
    setGalatAksi(null);
    tandaiLokal();
    try {
      await tandaiSemuaDibaca();
    } catch (err) {
      setGalatAksi(err.message);
      muat();
    }
  };

  const tampil = tab === 'semua' ? data : data.filter((n) => tabDari(n) === tab);
  // Daftar sudah terbaru dulu, jadi urutan kelompok mengikuti urutan data.
  const perKelompok = new Map();
  for (const n of tampil) {
    const k = kelompok(n.dibuat_pada);
    perKelompok.set(k, [...(perKelompok.get(k) ?? []), n]);
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div
          role="tablist"
          aria-label="Saring notifikasi"
          className="flex flex-wrap gap-1 rounded-3xl bg-background p-1"
        >
          {TAB.map(([k, label]) => (
            <button
              key={k}
              type="button"
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={cn(
                'inline-flex min-h-9 items-center gap-2 rounded-full px-3 text-sm font-medium',
                tab === k ? 'bg-secondary text-white' : 'hover:bg-muted',
              )}
            >
              {label}
              {k === 'semua' && belumDibaca > 0 && (
                <span className="rounded-full bg-primary px-1.5 text-xs text-secondary">
                  {belumDibaca}
                </span>
              )}
            </button>
          ))}
        </div>
        <Button
          variant="outline"
          className="ml-auto rounded-full"
          onClick={semuaDibaca}
          disabled={!belumDibaca}
        >
          <CheckCheck className="size-4" aria-hidden /> Tandai semua dibaca
        </Button>
      </div>

      {galatAksi && <Alert variant="error">{galatAksi}</Alert>}

      <div className="space-y-4 rounded-3xl bg-background p-3 sm:p-5">
        {!tampil.length && (
          <p className="py-14 text-center text-sm text-muted-foreground">
            {data.length ? 'Tidak ada notifikasi jenis ini.' : 'Belum ada notifikasi.'}
          </p>
        )}
        {[...perKelompok].map(([judul, isi]) => (
          <div key={judul}>
            <h2 className="mb-2 px-1 font-sans text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {judul}
            </h2>
            <ul className="space-y-2">
              {isi.map((n) => (
                <Baris key={n.id} n={n} onBuka={buka} />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
