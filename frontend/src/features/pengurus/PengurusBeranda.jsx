import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock,
  ChevronRight,
  CircleAlert,
  Clock,
  Gavel,
  Hourglass,
  Inbox,
  Loader2,
  UserPlus,
} from 'lucide-react';
import { ambilRingkasan } from '@/api/ringkasan';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { cn } from '@/lib/utils';
import { kartu } from './verifikasi/gaya';

const hariIni = new Intl.DateTimeFormat('id-ID', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
});

const BIRU = 'bg-[#e8f0fe] text-[#2563eb]';
const KUNING = 'bg-[#fef4e2] text-[#b45309]';
const ORANYE = 'bg-[#fff1e6] text-[#c2410c]';
const MERAH = 'bg-[#fdecec] text-[#dc2626]';

// [judul, isi]; isi: [label, ikon, warna, tautan ke halaman dengan filternya, ambil angka]
const KELOMPOK = [
  [
    'Perlu Tindak Lanjut',
    [
      ['Pendaftaran baru', UserPlus, BIRU, '/pengurus/verifikasi', (p) => p.pendaftaran_baru],
      ['Pengajuan baru', Inbox, BIRU, '/pengurus/pengajuan', (p) => p.pengajuan_baru],
      [
        'Menunggu kedatangan',
        Clock,
        KUNING,
        '/pengurus/pengajuan?status=diterima',
        (p) => p.menunggu_kedatangan,
      ],
      [
        'Akan kedaluwarsa (≤ 1 hari)',
        Hourglass,
        ORANYE,
        '/pengurus/pengajuan?status=akan_kedaluwarsa',
        (p) => p.akan_kedaluwarsa,
      ],
    ],
  ],
  [
    'Gadai Berisiko',
    [
      ['Siap lelang', Gavel, MERAH, 'siap_lelang'],
      ['Mendekati lelang', CircleAlert, ORANYE, 'mendekati_lelang'],
      ['Menunggak', CircleAlert, KUNING, 'menunggak'],
      ['Mendekati jatuh tempo', CalendarClock, BIRU, 'mendekati_jatuh_tempo'],
    ].map(([label, ikon, warna, penanda]) => [
      label,
      ikon,
      warna,
      `/pengurus/pemantauan?penanda=${penanda}`,
      (p) => p.berisiko[penanda],
    ]),
  ],
];

/**
 * Figma "02 Beranda" (60:184).
 * Peringatan yang perlu ditindaklanjuti (FR-20); klik kartu membuka halamannya dengan filter terpasang.
 * Kartu ringkasan, Aksi Cepat, dan Aktivitas Terbaru ditambah bersama fiturnya, tanpa "segera hadir".
 */
export function PengurusBeranda() {
  const [peringatan, setPeringatan] = useState(null);
  const [galat, setGalat] = useState('');
  const [tanggal] = useState(() => hariIni.format(new Date()));
  useJudul('Beranda', tanggal);

  useEffect(() => {
    ambilRingkasan().then(
      (d) => setPeringatan(d.peringatan),
      (e) => setGalat(e.message),
    );
  }, []);

  return (
    <div className="space-y-5">
      <p className="text-xs font-bold tracking-wider text-[#b42318]">DATA CONTOH</p>
      {galat && <Alert variant="error">{galat}</Alert>}
      {KELOMPOK.map(([judul, isi]) => (
        <section key={judul} className={cn(kartu, 'space-y-3')} aria-label={judul}>
          <h2 className="font-heading text-base font-bold text-[#101828]">{judul}</h2>
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
            {isi.map(([label, Ikon, warna, ke, ambil]) => (
              <Link
                key={label}
                to={ke}
                className="flex min-h-11 items-center gap-2.5 rounded-2xl bg-[#f5f7f6] p-3 hover:bg-[#eceeed]"
              >
                <span
                  className={cn(
                    'flex size-8.5 shrink-0 items-center justify-center rounded-full',
                    warna,
                  )}
                >
                  <Ikon className="size-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-heading text-xl font-bold tracking-tight text-[#101828]">
                    {peringatan ? (
                      ambil(peringatan)
                    ) : galat ? (
                      '–'
                    ) : (
                      <Loader2 className="my-1.5 size-4 animate-spin" aria-label="Memuat" />
                    )}
                  </span>
                  <span className="block text-xs font-medium text-[#667085]">{label}</span>
                </span>
                <ChevronRight className="size-4 shrink-0 text-[#667085]" aria-hidden />
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
