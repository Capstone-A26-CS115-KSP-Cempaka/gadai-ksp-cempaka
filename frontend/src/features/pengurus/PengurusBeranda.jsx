import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { api } from '@/api/axios';
import { ambilProfil } from '@/api/auth';
import { ambilRingkasan } from '@/api/ringkasan';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  IkonCentang,
  IkonDompet,
  IkonFile,
  IkonJam,
  IkonKotakMasuk,
  IkonKuitansi,
  IkonPanahKanan,
  IkonPeringatan,
  IkonPermata,
  IkonTambahOrang,
} from './ikon';
import { ambilBukti } from './pembayaran/api';
import { Lencana } from './pemantauan/PemantauanPage';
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

// Urutan = Figma "Perlu Tindak Lanjut" (3 kolom). [label, ikon, warna, tautan berfilter, ambil angka]
// p = peringatan dari GET /ringkasan, r = ringkasan dari GET /pemantauan.
const TINDAK_LANJUT = [
  ['Pendaftaran baru', IkonTambahOrang, BIRU, '/pengurus/verifikasi', (p) => p?.pendaftaran_baru],
  ['Pengajuan baru', IkonKotakMasuk, BIRU, '/pengurus/pengajuan', (p) => p?.pengajuan_baru],
  [
    'Jatuh tempo dekat',
    IkonJam,
    KUNING,
    pantau('penanda=mendekati_jatuh_tempo'),
    (p) => p?.berisiko.mendekati_jatuh_tempo,
  ],
  ['Menunggak', IkonPeringatan, MERAH, pantau('penanda=menunggak'), (p) => p?.berisiko.menunggak],
  [
    'Batas lelang',
    IkonPeringatan,
    MERAH,
    pantau('penanda=mendekati_lelang'),
    (p) => p?.berisiko.mendekati_lelang,
  ],
  [
    'Siap lelang',
    IkonPermata,
    GELAP,
    pantau('penanda=siap_lelang'),
    (p) => p?.berisiko.siap_lelang,
  ],
  [
    'Menunggu datang',
    IkonPeringatan,
    MERAH,
    '/pengurus/pengajuan?status=diterima',
    (p) => p?.menunggu_kedatangan,
  ],
  [
    'Risiko tunggakan tinggi',
    IkonPeringatan,
    MERAH,
    pantau('risiko=tinggi'),
    (_p, r) => r?.risiko.tinggi,
    'aktif',
  ],
  [
    'Akan kedaluwarsa',
    IkonPermata,
    GELAP,
    '/pengurus/pengajuan?status=akan_kedaluwarsa',
    (p) => p?.akan_kedaluwarsa,
  ],
];

const STATUS_GADAI = {
  ditebus: ['Ditebus', 'bg-[#e8f0fe] text-[#2563eb]'],
  dilelang: ['Dilelang', 'bg-[#f5f7f6] text-[#667085]'],
};
const STATUS_BAYAR = {
  valid: ['Tercatat', 'bg-[#e7f6ec] text-[#059638]'],
  batal: ['Dibatalkan', 'bg-[#fdecec] text-[#dc2626]'],
};

const KOLOM =
  'xl:grid xl:grid-cols-[130px_minmax(0,1fr)_170px_120px_150px_110px] xl:items-center xl:gap-3';

/** Angka, spinner saat memuat, atau "–" bila gagal. */
function Angka({ nilai, galat }) {
  if (nilai != null) return nilai;
  if (galat) return '–';
  return <Loader2 className="my-1.5 size-4 animate-spin" aria-label="Memuat" />;
}

function KartuRingkasan({ judul, Ikon, nilai, galat, keterangan, gelap }) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-2.5 rounded-3xl p-4',
        gelap ? 'bg-[#0e2a1a] text-white' : 'bg-white',
      )}
    >
      <div className="flex items-center gap-2">
        <p className={cn('flex-1 text-sm font-medium', !gelap && 'text-[#667085]')}>{judul}</p>
        <span
          className={cn(
            'flex size-8 shrink-0 items-center justify-center rounded-full',
            gelap ? 'bg-white/12 text-[#99ff00]' : 'bg-[#f5f7f6] text-[#0b5d2a]',
          )}
        >
          <Ikon className="size-4" />
        </span>
      </div>
      <p
        className={cn(
          'truncate font-heading text-[28px] leading-9 font-bold tracking-[-0.4px]',
          gelap ? 'text-[#99ff00]' : 'text-[#101828]',
        )}
      >
        <Angka nilai={nilai} galat={galat} />
      </p>
      <p className={cn('min-h-4 text-xs font-medium', !gelap && 'text-[#667085]')}>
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

/** Tabel "Aktivitas Terbaru": baris = kartu di layar sempit, grid di layar lebar. */
function AktivitasTerbaru({ data, galat, penanda }) {
  const [tab, setTab] = useState('transaksi');
  const baris = data?.[tab === 'transaksi' ? 'transaksi_terakhir' : 'pembayaran_terakhir'];

  return (
    <section className={cn(kartu, 'space-y-3')} aria-label="Aktivitas Terbaru">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="flex-1 font-heading text-base font-bold text-[#101828]">
          Aktivitas Terbaru
        </h2>
        <div className="flex gap-1 rounded-full bg-[#f5f7f6] p-1" role="tablist">
          {[
            ['transaksi', 'Transaksi terakhir'],
            ['pembayaran', 'Pembayaran terakhir'],
          ].map(([kunci, label]) => (
            <button
              key={kunci}
              type="button"
              role="tab"
              aria-selected={tab === kunci}
              onClick={() => setTab(kunci)}
              className={cn(
                'min-h-11 rounded-full px-3.5 text-xs font-semibold sm:min-h-0 sm:py-1.5',
                tab === kunci ? 'bg-[#0e2a1a] text-white' : 'text-[#667085]',
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-[#e4e7ec]">
        <div
          className={cn(
            KOLOM,
            'hidden h-10 border-b border-[#e4e7ec] bg-[#f5f7f6] px-4 text-xs font-semibold tracking-[0.6px] text-[#667085]',
          )}
        >
          <span>KODE</span>
          <span>ANGGOTA</span>
          <span>BARANG</span>
          <span>{tab === 'transaksi' ? 'PINJAMAN' : 'NOMINAL'}</span>
          <span>STATUS</span>
          <span>WAKTU</span>
        </div>
        {!baris ? (
          <p className="flex justify-center p-6 text-sm text-[#667085]">
            {galat ? (
              'Aktivitas belum bisa dimuat.'
            ) : (
              <Loader2 className="size-5 animate-spin" aria-label="Memuat" />
            )}
          </p>
        ) : baris.length === 0 ? (
          <p className="p-6 text-center text-sm text-[#667085]">
            {tab === 'transaksi' ? 'Belum ada transaksi gadai.' : 'Belum ada pembayaran.'}
          </p>
        ) : (
          baris.map((b) => {
            const [label, gaya] =
              tab === 'pembayaran'
                ? (STATUS_BAYAR[b.status] ?? [b.status, ''])
                : (STATUS_GADAI[b.status] ?? []);
            return (
              <Link
                key={b.kode_kuitansi ?? b.kode}
                to={`/pengurus/pembayaran/${b.kode}`}
                className={cn(
                  KOLOM,
                  'grid grid-cols-[1fr_auto] gap-x-3 gap-y-1 border-b border-[#e4e7ec] px-4 py-3 text-sm font-medium text-[#101828] last:border-b-0 hover:bg-[#fafbfa] xl:h-[50px] xl:py-0',
                )}
              >
                <span className="font-semibold text-[#0b5d2a]">{b.kode}</span>
                <span className="min-w-0 max-xl:col-span-2 max-xl:row-start-2">
                  <span className="block truncate">{b.anggota.nama}</span>
                  <span className="block text-xs text-[#667085]">{b.anggota.kode_anggota}</span>
                </span>
                <span className="truncate max-xl:col-span-2 max-xl:text-[#667085]">
                  {b.nama_barang}
                </span>
                <span className="max-xl:row-start-1 max-xl:col-start-2 max-xl:text-right">
                  {formatRupiah(tab === 'transaksi' ? b.pinjaman : b.nominal)}
                </span>
                <span>
                  {label ? (
                    <Tag label={label} gaya={gaya} />
                  ) : (
                    <Lencana penanda={penanda[b.kode]} />
                  )}
                </span>
                <span className="font-normal text-[#667085] max-xl:text-right">
                  {waktuAktivitas(b.waktu)}
                </span>
              </Link>
            );
          })
        )}
      </div>
    </section>
  );
}

/**
 * Figma "02 Beranda" (60:184).
 * - Kartu ringkasan: GET /pemantauan (gadai aktif & pokok) + GET /ringkasan/pengurus (bulan ini).
 * - Perlu Tindak Lanjut (FR-20): klik ubin membuka halamannya dengan filter terpasang.
 * - Aksi Cepat: pintasan ke halaman kerja Pengurus (Gadai Langsung dihapus, FR-06 di luar lingkup).
 * - Aktivitas Terbaru: GET /ringkasan/pengurus; status gadai aktif memakai penanda Pemantauan.
 */
export function PengurusBeranda() {
  const [tanggal] = useState(() => hariIni.format(new Date()));
  const [nama, setNama] = useState('');
  const [peringatan, setPeringatan] = useState(null);
  const [pantauan, setPantauan] = useState(null);
  const [pengurus, setPengurus] = useState(null);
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
    api.get('/pemantauan').then(({ data }) => setPantauan(data), gagal('pantauan'));
    api.get('/ringkasan/pengurus').then(({ data }) => setPengurus(data.data), gagal('pengurus'));
    ambilBukti('menunggu').then((d) => setBukti(d.length), gagal('bukti'));
  }, []);

  const pesanGalat = [...new Set(Object.values(galat))];
  const aktif = pantauan?.ringkasan.total_aktif;
  const pokok = pantauan?.data.reduce((s, t) => s + Number(t.pinjaman), 0);
  const bulan = pengurus?.bulan_ini;
  const penanda = Object.fromEntries((pantauan?.data ?? []).map((t) => [t.kode, t.penanda]));

  return (
    <div className="space-y-5">
      {pesanGalat.map((p) => (
        <Alert key={p} variant="error">
          {p}
        </Alert>
      ))}

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Ringkasan">
        <KartuRingkasan
          gelap
          judul="Transaksi aktif"
          Ikon={IkonFile}
          nilai={aktif}
          galat={galat.pantauan}
          keterangan="gadai berstatus Gadai Aktif"
        />
        <KartuRingkasan
          judul="Total pokok beredar"
          Ikon={IkonDompet}
          nilai={pokok != null ? rupiahRingkas.format(pokok) : null}
          galat={galat.pantauan}
          keterangan={`dari ${aktif} transaksi`}
        />
        <KartuRingkasan
          judul="Bunga diterima bulan ini"
          Ikon={IkonKuitansi}
          nilai={bulan && rupiahRingkas.format(bulan.bunga_diterima)}
          galat={galat.pengurus}
          keterangan={`${bulan?.jumlah_pembayaran} pembayaran`}
        />
        <KartuRingkasan
          judul="Penebusan bulan ini"
          Ikon={IkonCentang}
          nilai={bulan?.jumlah_penebusan}
          galat={galat.pengurus}
          keterangan={bulan && `${rupiahRingkas.format(bulan.pokok_kembali)} pokok kembali`}
        />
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
            {TINDAK_LANJUT.map(([label, Ikon, warnaIkon, ke, ambil, sumber]) => (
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
                  <Ikon className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-heading text-xl font-bold tracking-tight text-[#101828]">
                    <Angka
                      nilai={ambil(peringatan, pantauan?.ringkasan)}
                      galat={sumber === 'aktif' ? galat.pantauan : galat.peringatan}
                    />
                  </span>
                  <span className="block truncate text-xs font-medium text-[#667085]">{label}</span>
                </span>
                <IkonPanahKanan className="size-3.5 shrink-0 text-[#667085]" />
              </Link>
            ))}
          </div>
        </section>

        <section
          className={cn(kartu, 'flex shrink-0 flex-col gap-2.5 lg:w-70')}
          aria-label="Aksi Cepat"
        >
          <h2 className="font-heading text-base font-bold text-[#101828]">Aksi Cepat</h2>
          <Link to="/pengurus/pengajuan" className={cn(pill, warna.gelap)}>
            Tinjau Pengajuan
          </Link>
          <Link to="/pengurus/pembayaran" className={cn(pill, warna.soft)}>
            Catat Pembayaran Bunga
          </Link>
          <Link to="/pengurus/pembayaran?tab=verifikasi" className={cn(pill, warna.soft)}>
            Verifikasi Bukti Transfer{bukti ? ` (${bukti})` : ''}
          </Link>
        </section>
      </div>

      <AktivitasTerbaru data={pengurus} galat={galat.pengurus} penanda={penanda} />
    </div>
  );
}
