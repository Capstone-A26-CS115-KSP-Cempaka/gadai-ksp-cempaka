import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CircleAlert,
  ChevronRight,
  Clock,
  FileText,
  Gavel,
  Hourglass,
  Inbox,
  Loader2,
  UserPlus,
  Wallet,
} from 'lucide-react';
import { api } from '@/api/axios';
import { ambilProfil } from '@/api/auth';
import { ambilRingkasan } from '@/api/ringkasan';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { cn } from '@/lib/utils';
import { ambilBukti } from './pembayaran/api';
import { kartu, pill, warna } from './verifikasi/gaya';

const hariIni = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
});
// "Rp 742,5 jt" seperti kartu Figma; angka lengkap ada di halaman Pemantauan.
const rupiahRingkas = new Intl.NumberFormat('id-ID', {
  style: 'currency',
  currency: 'IDR',
  notation: 'compact',
  maximumFractionDigits: 1,
});

const BIRU = 'bg-[#e8f0fe] text-[#2563eb]';
const KUNING = 'bg-[#fef4e2] text-[#b45309]';
const MERAH = 'bg-[#fdecec] text-[#dc2626]';
const GELAP = 'bg-[#0e2a1a] text-[#99ff00]';

const pantau = (penanda) => `/pengurus/pemantauan?penanda=${penanda}`;

// Urutan = Figma "Perlu Tindak Lanjut" (3 kolom). [label, ikon, warna, tautan berfilter, ambil angka]
const TINDAK_LANJUT = [
  ['Pendaftaran baru', UserPlus, BIRU, '/pengurus/verifikasi', (p) => p.pendaftaran_baru],
  ['Pengajuan baru', Inbox, BIRU, '/pengurus/pengajuan', (p) => p.pengajuan_baru],
  [
    'Jatuh tempo dekat',
    Clock,
    KUNING,
    pantau('mendekati_jatuh_tempo'),
    (p) => p.berisiko.mendekati_jatuh_tempo,
  ],
  ['Menunggak', CircleAlert, MERAH, pantau('menunggak'), (p) => p.berisiko.menunggak],
  [
    'Mendekati lelang',
    CircleAlert,
    MERAH,
    pantau('mendekati_lelang'),
    (p) => p.berisiko.mendekati_lelang,
  ],
  ['Siap lelang', Gavel, GELAP, pantau('siap_lelang'), (p) => p.berisiko.siap_lelang],
  [
    'Menunggu datang',
    Clock,
    MERAH,
    '/pengurus/pengajuan?status=diterima',
    (p) => p.menunggu_kedatangan,
  ],
  [
    'Akan kedaluwarsa (≤ 1 hari)',
    Hourglass,
    GELAP,
    '/pengurus/pengajuan?status=akan_kedaluwarsa',
    (p) => p.akan_kedaluwarsa,
  ],
];

/** Angka, spinner saat memuat, atau "–" bila gagal. */
function Angka({ nilai, galat }) {
  if (nilai != null) return nilai;
  if (galat) return '–';
  return <Loader2 className="my-1.5 size-4 animate-spin" aria-label="Memuat" />;
}

/**
 * Figma "02 Beranda" (60:184).
 * - Kartu ringkasan dari GET /pemantauan (jumlah & pokok gadai aktif).
 * - Perlu Tindak Lanjut (FR-20): klik ubin membuka halamannya dengan filter terpasang.
 * - Aksi Cepat: pintasan ke halaman kerja Pengurus.
 * Belum dipasang (tanpa "segera hadir", NFR-13): kartu bunga & penebusan bulan ini, Aktivitas
 * Terbaru, dan ubin risiko tunggakan, karena endpoint untuk Pengurus belum ada.
 */
export function PengurusBeranda() {
  const [tanggal] = useState(() => hariIni.format(new Date()));
  const [nama, setNama] = useState('');
  const [peringatan, setPeringatan] = useState(null);
  const [aktif, setAktif] = useState(null);
  const [bukti, setBukti] = useState(null);
  const [galat, setGalat] = useState({});
  useJudul(nama ? `Halo, ${nama}` : 'Beranda', `${tanggal} · ringkasan operasional hari ini`);

  useEffect(() => {
    const gagal = (kunci) => (e) => setGalat((g) => ({ ...g, [kunci]: e.message }));
    ambilProfil().then(
      (p) => setNama(p.username),
      () => {}, // judul cadangan "Beranda"
    );
    ambilRingkasan().then((d) => setPeringatan(d.peringatan), gagal('peringatan'));
    api.get('/pemantauan').then(
      ({ data }) =>
        setAktif({
          jumlah: data.ringkasan.total_aktif,
          pokok: data.data.reduce((s, t) => s + Number(t.pinjaman), 0),
        }),
      gagal('aktif'),
    );
    ambilBukti('menunggu').then((d) => setBukti(d.length), gagal('bukti'));
  }, []);

  const pesanGalat = [...new Set(Object.values(galat))];

  return (
    <div className="space-y-5">
      <p className="text-xs font-bold tracking-wider text-[#b42318]">DATA CONTOH</p>
      {pesanGalat.map((p) => (
        <Alert key={p} variant="error">
          {p}
        </Alert>
      ))}

      <section className="grid gap-4 sm:grid-cols-2" aria-label="Ringkasan">
        <div className="flex flex-col gap-2.5 rounded-3xl bg-[#0e2a1a] p-4 text-white">
          <div className="flex items-center">
            <p className="flex-1 text-sm font-medium">Transaksi aktif</p>
            <span className="flex size-8 items-center justify-center rounded-full bg-white/12">
              <FileText className="size-4 text-[#99ff00]" aria-hidden />
            </span>
          </div>
          <p className="font-heading text-[28px] leading-9 font-bold tracking-[-0.4px] text-[#99ff00]">
            <Angka nilai={aktif?.jumlah} galat={galat.aktif} />
          </p>
          <p className="text-xs font-medium">gadai berstatus Gadai Aktif</p>
        </div>
        <div className="flex flex-col gap-2.5 rounded-3xl bg-white p-4">
          <div className="flex items-center">
            <p className="flex-1 text-sm font-medium text-[#667085]">Total pokok beredar</p>
            <span className="flex size-8 items-center justify-center rounded-full bg-[#f5f7f6]">
              <Wallet className="size-4 text-[#0b5d2a]" aria-hidden />
            </span>
          </div>
          <p className="font-heading text-[28px] leading-9 font-bold tracking-[-0.4px] text-[#101828]">
            <Angka nilai={aktif && rupiahRingkas.format(aktif.pokok)} galat={galat.aktif} />
          </p>
          <p className="text-xs font-medium text-[#667085]">
            {aktif ? `dari ${aktif.jumlah} transaksi` : ' '}
          </p>
        </div>
      </section>

      <div className="flex flex-col gap-4 lg:flex-row">
        <section className={cn(kartu, 'min-w-0 flex-1 space-y-3')} aria-label="Perlu Tindak Lanjut">
          <div className="flex items-center">
            <h2 className="flex-1 font-heading text-base font-bold text-[#101828]">
              Perlu Tindak Lanjut
            </h2>
            <Link
              to="/pengurus/pemantauan"
              className="inline-flex min-h-11 items-center text-xs font-semibold text-[#0b5d2a]"
            >
              Lihat pemantauan
            </Link>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {TINDAK_LANJUT.map(([label, Ikon, warnaIkon, ke, ambil]) => (
              <Link
                key={label}
                to={ke}
                className="flex min-h-11 items-center gap-2.5 rounded-2xl bg-[#f5f7f6] p-3 hover:bg-[#eceeed]"
              >
                <span
                  className={cn(
                    'flex size-8.5 shrink-0 items-center justify-center rounded-full',
                    warnaIkon,
                  )}
                >
                  <Ikon className="size-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-heading text-xl font-bold tracking-tight text-[#101828]">
                    <Angka nilai={peringatan && ambil(peringatan)} galat={galat.peringatan} />
                  </span>
                  <span className="block truncate text-xs font-medium text-[#667085]">{label}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-[#667085]" aria-hidden />
              </Link>
            ))}
          </div>
        </section>

        <section
          className={cn(kartu, 'flex shrink-0 flex-col gap-2.5 lg:w-70')}
          aria-label="Aksi Cepat"
        >
          <h2 className="font-heading text-base font-bold text-[#101828]">Aksi Cepat</h2>
          <Link to="/pengurus/gadai-langsung" className={cn(pill, warna.lime)}>
            + Gadai Langsung
          </Link>
          <Link to="/pengurus/pengajuan" className={cn(pill, warna.gelap)}>
            Tinjau Pengajuan
          </Link>
          <Link to="/pengurus/pembayaran" className={cn(pill, warna.soft)}>
            Catat Pembayaran Bunga
          </Link>
          <Link to="/pengurus/pembayaran?tab=bukti" className={cn(pill, warna.soft)}>
            Verifikasi Bukti Transfer{bukti ? ` (${bukti})` : ''}
          </Link>
        </section>
      </div>
    </div>
  );
}
