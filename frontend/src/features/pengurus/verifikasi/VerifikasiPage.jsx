import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowDownUp, IdCard, Loader2, Lock, Search, UserRound } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import { kelasBarTabPonsel, kelasTabPonsel } from '@/features/anggota/Alur';
import { getPendaftaran } from './api';
import { kartu, pill, warna } from './gaya';
import { PeriksaPendaftaran } from './PeriksaPendaftaran';

const TAB = [
  ['menunggu', 'Menunggu verifikasi'],
  ['aktif', 'Aktif'],
  ['ditolak', 'Ditolak'],
];

const KOSONG = {
  menunggu: [
    'Belum ada pendaftaran baru',
    'Pendaftaran anggota baru dari portal akan muncul di sini untuk diperiksa.',
  ],
  aktif: ['Belum ada anggota aktif', 'Pendaftaran yang diterima akan muncul di sini.'],
  ditolak: ['Belum ada pendaftaran ditolak', 'Pendaftaran yang ditolak akan muncul di sini.'],
};

/**
 * FR-42 · Figma S-02 (daftar), S-02 Kosong, lalu alur periksa 3 langkah di /pengurus/verifikasi/:id.
 */
export function VerifikasiPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const status = params.get('status') ?? 'menunggu';

  const keDaftar = (pesan) =>
    navigate(
      { pathname: '/pengurus/verifikasi', search: params.toString() },
      { state: pesan && { pesan } },
    );

  // Daftar dimuat ulang saat kembali dari halaman periksa (key berubah).
  const [versi, setVersi] = useState(0);
  if (id)
    return (
      <PeriksaPendaftaran
        key={id}
        id={id}
        onKembali={keDaftar}
        onBerubah={() => setVersi((v) => v + 1)}
      />
    );
  return <DaftarPendaftaran key={versi} status={status} />;
}

function DaftarPendaftaran({ status }) {
  useJudul('Pendaftaran Anggota', 'Verifikasi calon anggota dengan unggah KTP');
  const { state } = useLocation();
  const [params, setParams] = useSearchParams();
  const [cari, setCari] = useState('');
  const [terbaru, setTerbaru] = useState(true);

  // Hasil muat ditandai kuncinya (status) agar data lama tidak tampil saat tab berganti.
  const [hasil, setHasil] = useState({ status: null, data: null, galat: '' });
  const daftar = hasil.status === status ? hasil.data : null;
  const galat = hasil.status === status ? hasil.galat : '';
  const [jumlahMenunggu, setJumlahMenunggu] = useState(null);

  const muat = useCallback(() => {
    getPendaftaran(status).then(
      (d) => {
        setHasil({ status, data: d, galat: '' });
        if (status === 'menunggu') setJumlahMenunggu(d.length);
      },
      (e) => setHasil({ status, data: null, galat: e.message }),
    );
    if (status !== 'menunggu')
      getPendaftaran('menunggu').then(
        (d) => setJumlahMenunggu(d.length),
        () => {},
      );
  }, [status]);
  useEffect(muat, [muat]);

  const kata = cari.trim().toLowerCase();
  const cocok = daftar?.filter(
    (a) =>
      !kata ||
      a.nama_sesuai_ktp.toLowerCase().includes(kata) ||
      a.kode_pendaftaran?.toLowerCase().includes(kata),
  );
  // Backend mengirim terlama dulu.
  const tersaring = terbaru ? cocok?.toReversed() : cocok;
  const [judulKosong, subKosong] = KOSONG[status];

  return (
    <div className="space-y-4">
      {state?.pesan && <Alert variant="success">{state.pesan}</Alert>}

      <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
        <div
          role="tablist"
          className={cn(
            'flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-white p-1',
            kelasBarTabPonsel,
          )}
        >
          {TAB.map(([nilai, label]) => (
            <button
              key={nilai}
              role="tab"
              aria-selected={status === nilai}
              onClick={() => setParams(nilai === 'menunggu' ? {} : { status: nilai })}
              className={cn(
                'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold',
                kelasTabPonsel,
                status === nilai ? 'bg-[#0e2a1a] text-white' : 'text-[#667085]',
              )}
            >
              {label}
              {nilai === 'menunggu' && jumlahMenunggu !== null && (
                <span className="rounded-full bg-[#b6f24a] px-1.5 text-xs text-[#0e2a1a]">
                  {jumlahMenunggu}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="flex gap-2.5 md:ml-auto">
          <label className="flex min-h-11 flex-1 items-center gap-2 rounded-full bg-white px-4 md:w-56 md:flex-none">
            <Search className="size-4 shrink-0 text-[#667085]" aria-hidden />
            <span className="sr-only">Cari pendaftaran</span>
            <input
              type="search"
              value={cari}
              onChange={(e) => setCari(e.target.value)}
              placeholder="Cari nomor DF / nama"
              className="w-full bg-transparent text-base outline-none placeholder:text-[#667085] sm:text-sm"
            />
          </label>
          <button
            type="button"
            onClick={() => setTerbaru((t) => !t)}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-semibold text-[#101828] max-sm:w-11 max-sm:justify-center max-sm:px-0"
          >
            <ArrowDownUp className="size-4" aria-hidden />
            <span className="max-sm:sr-only">{terbaru ? 'Urut terbaru' : 'Urut terlama'}</span>
          </button>
        </div>
      </div>

      <section className={cn(kartu, 'py-2')} aria-label={TAB.find(([n]) => n === status)[1]}>
        {galat && (
          <div className="py-3">
            <Alert variant="error">{galat}</Alert>
          </div>
        )}
        {!daftar && !galat && (
          <p className="flex items-center gap-2 py-3 text-sm text-[#667085]">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Memuat data…
          </p>
        )}
        {tersaring?.length === 0 && (
          <div className="flex flex-col items-center px-4 py-16 text-center">
            <span className="flex size-14 items-center justify-center rounded-full border border-[#e4e7ec] text-[#0b5d2a]">
              <UserRound className="size-6" aria-hidden />
            </span>
            <p className="mt-4 font-heading font-bold text-[#101828]">
              {kata ? 'Tidak ada pendaftaran yang cocok' : judulKosong}
            </p>
            <p className="mt-1 max-w-sm text-sm text-[#667085]">
              {kata ? 'Coba kata kunci lain.' : subKosong}
            </p>
          </div>
        )}
        {tersaring?.length > 0 && (
          <ul className="divide-y divide-[#e4e7ec]">
            {tersaring.map((a) => (
              <li
                key={a.id}
                className="flex items-center gap-3 py-3 max-sm:flex-col max-sm:items-stretch max-sm:py-4"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#e8f0fe] text-[#2563eb] max-sm:self-start">
                  <IdCard className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-[#101828]">{a.nama_sesuai_ktp}</p>
                  <p className="truncate text-xs text-[#667085]">
                    {a.kode_pendaftaran}, NIK {a.nik_tersamar}
                  </p>
                </div>
                <div className="sm:w-40">
                  <p className="text-xs text-[#667085]">Diajukan</p>
                  <p className="text-sm font-medium whitespace-nowrap text-[#101828]">
                    {formatTanggalJam(a.dibuat_pada)}
                  </p>
                </div>
                <Link
                  to={{ pathname: `/pengurus/verifikasi/${a.id}`, search: params.toString() }}
                  className={cn(
                    pill,
                    status === 'menunggu' ? warna.lime : warna.soft,
                    'h-10 shrink-0 px-4 max-sm:h-11',
                  )}
                >
                  {status === 'menunggu' ? 'Periksa' : 'Lihat'}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="flex items-center gap-2.5 px-3 text-xs text-[#101828]">
        <Lock className="size-4 shrink-0 text-[#667085]" aria-hidden />
        NIK hanya ditampilkan tersamar. Foto KTP hanya terbuka saat memeriksa pendaftaran.
      </p>
    </div>
  );
}
