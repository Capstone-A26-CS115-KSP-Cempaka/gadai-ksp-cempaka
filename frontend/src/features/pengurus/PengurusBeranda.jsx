import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';
import { api } from '@/api/axios';
import { ambilProfil } from '@/api/auth';
import { ambilRingkasan } from '@/api/ringkasan';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import { IkonJam, IkonKotakMasuk, IkonPeringatan, IkonPermata, IkonTambahOrang } from './ikon';
import { ambilJumlahBukti } from './pembayaran/api';
import { Lencana } from './pemantauan/Lencana';
import { kartu, pill, warna } from './verifikasi/gaya';
import { waktuAktivitas } from './waktu';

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
const KUNING = 'bg-[#fef4e2] text-[#d97706]';
const MERAH = 'bg-[#fdecec] text-[#dc2626]';
const GELAP = 'bg-[#0e2a1a] text-[#99ff00]';

const pantau = (q) => `/pengurus/pemantauan?${q}`;

// Figma S-01 "Perlu tindakan": [judul grup, [label, ikon, warna, tautan berfilter, ambil angka, sumber]].
// p = peringatan dari GET /ringkasan, r = ringkasan dari GET /pemantauan.
const KEANGGOTAAN = [
  'Keanggotaan & pengajuan',
  [
    ['Pendaftaran baru', IkonTambahOrang, BIRU, '/pengurus/verifikasi', (p) => p?.pendaftaran_baru],
    ['Pengajuan baru', IkonKotakMasuk, BIRU, '/pengurus/pengajuan', (p) => p?.pengajuan_baru],
    [
      'Menunggu datang',
      IkonPeringatan,
      MERAH,
      '/pengurus/pengajuan?status=diterima',
      (p) => p?.menunggu_kedatangan,
    ],
    [
      'Akan kedaluwarsa',
      IkonPermata,
      GELAP,
      '/pengurus/pengajuan?status=akan_kedaluwarsa',
      (p) => p?.akan_kedaluwarsa,
    ],
  ],
];
const PEMBAYARAN = [
  'Pembayaran & risiko',
  [
    [
      'Mendekati jatuh tempo',
      IkonJam,
      KUNING,
      pantau('penanda=mendekati_jatuh_tempo'),
      (p) => p?.berisiko.mendekati_jatuh_tempo,
    ],
    ['Menunggak', IkonPeringatan, MERAH, pantau('penanda=menunggak'), (p) => p?.berisiko.menunggak],
    [
      'Risiko tunggakan tinggi',
      IkonPeringatan,
      MERAH,
      pantau('risiko=tinggi'),
      (_p, r) => r?.risiko.tinggi,
      'aktif',
    ],
  ],
];
const LELANG = [
  'Lelang',
  [
    [
      'Mendekati batas lelang',
      IkonPeringatan,
      MERAH,
      pantau('penanda=mendekati_lelang'),
      (p) => p?.berisiko.mendekati_lelang,
    ],
    [
      'Melewati batas lelang',
      IkonPermata,
      GELAP,
      pantau('penanda=siap_lelang'),
      (p) => p?.berisiko.siap_lelang,
    ],
  ],
];

const STATUS_GADAI = {
  ditebus: ['Ditebus', 'bg-[#e8f0fe] text-[#2563eb]'],
  dilelang: ['Dilelang', 'bg-[#fef0c7] text-[#b54708]'],
  terjual: ['Terjual', 'bg-[#f5f7f6] text-[#667085]'],
};
const STATUS_BAYAR = {
  valid: ['Tercatat', 'bg-[#e7f6ec] text-[#059638]'],
  batal: ['Dibatalkan', 'bg-[#fdecec] text-[#dc2626]'],
};

/** Angka, spinner saat memuat, atau "–" bila gagal. */
function Angka({ nilai, galat }) {
  if (nilai != null) return nilai;
  if (galat) return '–';
  return <Loader2 className="my-1.5 size-4 animate-spin" aria-label="Memuat" />;
}

function KartuRingkasan({ judul, nilai, galat, keterangan, gelap }) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-1.5 rounded-3xl px-5 py-4 max-sm:gap-1 max-sm:p-3.5',
        gelap ? 'bg-[#0e2a1a] text-white' : 'bg-white',
      )}
    >
      <p
        className={cn(
          'text-sm max-sm:text-xs max-sm:font-medium',
          gelap ? 'text-white/85' : 'text-[#667085]',
        )}
      >
        {judul}
      </p>
      <p
        className={cn(
          'truncate font-heading text-[28px] leading-9 font-bold tracking-[-0.4px] max-sm:text-lg max-sm:leading-6',
          gelap ? 'text-[#99ff00]' : 'text-[#101828]',
        )}
      >
        <Angka nilai={nilai} galat={galat} />
      </p>
      <p
        className={cn(
          'min-h-4 text-xs max-sm:min-h-3.5 max-sm:text-[11px] max-sm:leading-3.5 max-sm:font-medium',
          gelap ? 'text-white/85' : 'text-[#667085]',
        )}
      >
        {nilai != null ? keterangan : ''}
      </p>
    </div>
  );
}

function Tag({ label, gaya }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full py-1 pr-3 pl-2.5 text-xs font-semibold whitespace-nowrap',
        gaya,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {label}
    </span>
  );
}

/** Satu grup "Perlu tindakan": baris pill abu, ikon bulat, angka, chevron. */
function GrupTindakan({ grup: [judul, baris], peringatan, ringkasan, galat }) {
  return (
    <div>
      <h3 className="mb-2 text-xs max-sm:mb-1.5 font-semibold tracking-[0.6px] text-[#667085] uppercase">
        {judul}
      </h3>
      <ul className="space-y-2 max-sm:space-y-1.5">
        {baris.map(([label, Ikon, warnaIkon, ke, ambil, sumber]) => (
          <li key={label}>
            <Link
              to={ke}
              className="flex min-h-12 items-center gap-3 rounded-2xl bg-[#f5f7f6] py-2 pr-3 pl-2.5 hover:bg-[#eceeed] max-sm:gap-2.5 max-sm:rounded-[14px] max-sm:px-3"
            >
              <span
                className={cn(
                  'flex size-8 shrink-0 items-center justify-center rounded-full',
                  warnaIkon,
                )}
              >
                <Ikon className="size-4" />
              </span>
              <span className="min-w-0 flex-1 truncate text-sm text-[#101828] max-sm:font-medium">
                {label}
              </span>
              <span className="font-heading font-bold text-[#101828]">
                <Angka
                  nilai={ambil(peringatan, ringkasan)}
                  galat={sumber === 'aktif' ? galat.pantauan : galat.peringatan}
                />
              </span>
              <ChevronRight className="size-4 shrink-0 text-[#667085]" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Data bersama Beranda & Aktivitas Terbaru. */
function useDataBeranda() {
  const [peringatan, setPeringatan] = useState(null);
  const [pantauan, setPantauan] = useState(null);
  const [pengurus, setPengurus] = useState(null);
  const [galat, setGalat] = useState({});
  useEffect(() => {
    const gagal = (kunci) => (e) => setGalat((g) => ({ ...g, [kunci]: e.message }));
    ambilRingkasan().then((d) => setPeringatan(d.peringatan), gagal('peringatan'));
    api.get('/pemantauan').then(({ data }) => setPantauan(data), gagal('pantauan'));
    api.get('/ringkasan/pengurus').then(({ data }) => setPengurus(data.data), gagal('pengurus'));
  }, []);
  const penanda = Object.fromEntries((pantauan?.data ?? []).map((t) => [t.kode, t.penanda]));
  return { peringatan, pantauan, pengurus, galat, setGalat, penanda };
}

/** Status baris aktivitas: status bayar, status gadai selesai, atau penanda Pemantauan. */
function StatusAktivitas({ b, jenis, penanda }) {
  const [label, gaya] =
    jenis === 'pembayaran'
      ? (STATUS_BAYAR[b.status] ?? [b.status, ''])
      : (STATUS_GADAI[b.status] ?? []);
  return label ? <Tag label={label} gaya={gaya} /> : <Lencana penanda={penanda[b.kode]} />;
}

/** Baris aktivitas (Figma S-01b): nama + kode anggota, kode GD + barang, nominal + waktu, status. */
function BarisAktivitas({ b, jenis, penanda }) {
  return (
    <Link
      to={`/pengurus/pembayaran/${b.kode}`}
      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1.5 border-b border-[#e4e7ec] py-3.5 last:border-b-0 hover:bg-[#fafbfa] md:grid-cols-[minmax(0,1fr)_150px_170px_16px]"
    >
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold text-[#101828]">
          {b.anggota.nama}{' '}
          <span className="text-xs font-normal text-[#667085]">{b.anggota.kode_anggota}</span>
        </span>
        <span className="block truncate text-xs text-[#667085]">
          {b.kode}, {b.nama_barang}
        </span>
      </span>
      <span className="text-right md:text-left">
        <span className="block text-sm font-semibold text-[#101828]">
          {formatRupiah(jenis === 'transaksi' ? b.pinjaman : b.nominal)}
        </span>
        <span className="block text-xs text-[#667085]">{waktuAktivitas(b.waktu)}</span>
      </span>
      <span className="col-span-2 md:col-span-1">
        <StatusAktivitas b={b} jenis={jenis} penanda={penanda} />
      </span>
      <ChevronRight className="hidden size-4 text-[#667085] md:block" aria-hidden />
    </Link>
  );
}

/** Figma "S-01b Aktivitas Terbaru": transaksi & pembayaran yang baru dicatat. */
export function AktivitasPage() {
  useJudul('Aktivitas Terbaru', 'Transaksi dan pembayaran yang baru dicatat');
  const { pengurus, galat, penanda } = useDataBeranda();
  const [jenis, setJenis] = useState('transaksi');
  const baris = pengurus?.[jenis === 'transaksi' ? 'transaksi_terakhir' : 'pembayaran_terakhir'];

  return (
    <div className="space-y-4">
      <div className="flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-full bg-white p-1">
        <Link
          to="/pengurus"
          className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold text-[#101828] hover:bg-muted"
        >
          <ChevronLeft className="size-4" aria-hidden /> Beranda
        </Link>
        {[
          ['transaksi', 'Transaksi terakhir'],
          ['pembayaran', 'Pembayaran terakhir'],
        ].map(([kunci, label]) => (
          <button
            key={kunci}
            type="button"
            aria-pressed={jenis === kunci}
            onClick={() => setJenis(kunci)}
            className={cn(
              'min-h-10 shrink-0 rounded-full px-4 text-sm font-semibold whitespace-nowrap',
              jenis === kunci ? 'bg-[#0e2a1a] text-white' : 'text-[#667085] hover:bg-muted',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <section
        className={cn(kartu, 'py-2')}
        aria-label={jenis === 'transaksi' ? 'Transaksi terakhir' : 'Pembayaran terakhir'}
      >
        {!baris ? (
          <p className="flex justify-center p-6 text-sm text-[#667085]">
            {galat.pengurus ? (
              'Aktivitas belum bisa dimuat.'
            ) : (
              <Loader2 className="size-5 animate-spin" aria-label="Memuat" />
            )}
          </p>
        ) : baris.length === 0 ? (
          <p className="p-6 text-center text-sm text-[#667085]">
            {jenis === 'transaksi' ? 'Belum ada transaksi gadai.' : 'Belum ada pembayaran.'}
          </p>
        ) : (
          baris.map((b) => (
            <BarisAktivitas key={b.kode_kuitansi ?? b.kode} b={b} jenis={jenis} penanda={penanda} />
          ))
        )}
      </section>
    </div>
  );
}

/**
 * Figma "S-01 Beranda" (1074:10535).
 * - Kartu ringkasan: GET /pemantauan (gadai aktif & pokok) + GET /ringkasan/pengurus (bulan ini).
 * - Perlu tindakan (FR-20): klik baris membuka halamannya dengan filter terpasang.
 * - Aksi cepat: pintasan ke halaman kerja Pengurus.
 * - Aktivitas terbaru: 2 transaksi terakhir; daftar lengkap di S-01b.
 */
export function PengurusBeranda() {
  const [tanggal] = useState(() => hariIni.format(new Date()));
  const [nama, setNama] = useState('');
  const [bukti, setBukti] = useState(null);
  const { peringatan, pantauan, pengurus, galat, setGalat } = useDataBeranda();
  useJudul(nama ? `Halo, ${nama}` : 'Beranda', `${tanggal}, ringkasan operasional hari ini`);

  useEffect(() => {
    ambilProfil().then(
      (p) => setNama(p.username),
      () => {}, // judul cadangan "Beranda"
    );
    ambilJumlahBukti().then(setBukti, (e) => setGalat((g) => ({ ...g, bukti: e.message })));
  }, [setGalat]);

  const pesanGalat = [...new Set(Object.values(galat))];
  const aktif = pantauan?.ringkasan.total_aktif;
  const pokok = pantauan?.data.reduce((s, t) => s + Number(t.pinjaman), 0);
  const bulan = pengurus?.bulan_ini;
  const terbaru = pengurus?.transaksi_terakhir.slice(0, 2);
  const isiGrup = { peringatan, ringkasan: pantauan?.ringkasan, galat };

  return (
    <div className="space-y-4">
      {pesanGalat.map((p) => (
        <Alert key={p} variant="error">
          {p}
        </Alert>
      ))}

      <section className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4" aria-label="Ringkasan">
        <KartuRingkasan
          gelap
          judul="Transaksi aktif"
          nilai={aktif}
          galat={galat.pantauan}
          keterangan="gadai berstatus Gadai Aktif"
        />
        <KartuRingkasan
          judul="Total pokok beredar"
          nilai={pokok != null ? rupiahRingkas.format(pokok) : null}
          galat={galat.pantauan}
          keterangan={`dari ${aktif} transaksi`}
        />
        <KartuRingkasan
          judul="Bunga diterima bulan ini"
          nilai={bulan && rupiahRingkas.format(bulan.bunga_diterima)}
          galat={galat.pengurus}
          keterangan={`${bulan?.jumlah_pembayaran} pembayaran`}
        />
        <KartuRingkasan
          judul="Penebusan bulan ini"
          nilai={bulan?.jumlah_penebusan}
          galat={galat.pengurus}
          keterangan={bulan && `${rupiahRingkas.format(bulan.pokok_kembali)} pokok kembali`}
        />
      </section>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <section className={cn(kartu, 'min-w-0 flex-1 space-y-4')} aria-labelledby="judul-tindakan">
          <div className="flex flex-wrap items-center gap-2 max-sm:flex-nowrap">
            <h2
              id="judul-tindakan"
              className="flex-1 font-heading text-lg font-bold whitespace-nowrap text-[#101828] max-sm:flex-none"
            >
              Perlu tindakan
            </h2>
            <p className="text-xs text-[#667085] max-sm:min-w-0 max-sm:flex-1 max-sm:text-right">
              Klik baris untuk membuka daftarnya
            </p>
          </div>
          <div className="grid gap-x-3 gap-y-4 md:grid-cols-2">
            <GrupTindakan grup={KEANGGOTAAN} {...isiGrup} />
            <div className="space-y-4">
              <GrupTindakan grup={PEMBAYARAN} {...isiGrup} />
              <GrupTindakan grup={LELANG} {...isiGrup} />
            </div>
          </div>
        </section>

        <section
          className={cn(kartu, 'flex shrink-0 flex-col gap-2.5 max-sm:gap-3 lg:w-70')}
          aria-labelledby="judul-aksi"
        >
          <h2
            id="judul-aksi"
            className="mb-1 font-heading max-sm:mb-0 text-lg font-bold text-[#101828]"
          >
            Aksi cepat
          </h2>
          <Link to="/pengurus/pengajuan" className={cn(pill, warna.gelap, 'max-sm:h-12')}>
            Tinjau Pengajuan
          </Link>
          <Link to="/pengurus/pembayaran" className={cn(pill, warna.soft, 'max-sm:h-12')}>
            Catat Pembayaran Bunga
          </Link>
          <Link
            to="/pengurus/pembayaran?tab=verifikasi"
            className={cn(pill, warna.soft, 'max-sm:h-12')}
          >
            Verifikasi Bukti Transfer{bukti ? ` (${bukti})` : ''}
          </Link>
        </section>
      </div>

      <section
        className={cn(
          kartu,
          'flex flex-wrap items-center gap-x-8 gap-y-3 py-4 max-sm:flex-col max-sm:items-stretch max-sm:gap-4',
        )}
        aria-labelledby="judul-aktivitas"
      >
        <h2 id="judul-aktivitas" className="font-heading font-bold text-[#101828]">
          Aktivitas terbaru
        </h2>
        <ul className="flex min-w-0 flex-1 flex-wrap gap-x-6 gap-y-2 max-sm:flex-col max-sm:gap-4">
          {!terbaru && (
            <li className="text-sm text-[#667085]">
              {galat.pengurus ? 'Aktivitas belum bisa dimuat.' : 'Memuat…'}
            </li>
          )}
          {terbaru?.length === 0 && (
            <li className="text-sm text-[#667085]">Belum ada transaksi gadai.</li>
          )}
          {terbaru?.map((b) => (
            <li key={b.kode} className="min-w-0">
              <Link to={`/pengurus/pembayaran/${b.kode}`} className="block hover:underline">
                <span className="block truncate text-sm font-semibold text-[#101828]">
                  {b.kode}, {b.anggota.nama}
                </span>
                <span className="block text-xs text-[#667085]">
                  {formatRupiah(b.pinjaman)}, {waktuAktivitas(b.waktu)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
        <Link
          to="/pengurus/aktivitas"
          className="inline-flex min-h-11 items-center gap-1 self-start text-sm font-semibold text-[#0b5d2a] max-sm:-mt-2"
        >
          Lihat semua aktivitas <ChevronRight className="size-4" aria-hidden />
        </Link>
      </section>
    </div>
  );
}
