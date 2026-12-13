import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowDownUp, IdCard, Loader2, Lock, Search, UserRound } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import { kelasBarTabPonsel, kelasTabPonsel } from '@/features/anggota/Alur';
import { halamanDariUrl, PER_HALAMAN } from '../pemantauan/halaman';
import { Paginasi } from '../pemantauan/Paginasi';
import { getDaftarAnggota } from './api';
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
 * Daftar per halaman dari server (aturan Pemantauan); saringan di URL ikut dibawa ke halaman periksa.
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
  // Aturan Pemantauan: 20 per halaman dari server; cari, urut, halaman di URL (?cari=&urut=&hal=).
  const cari = params.get('cari') ?? '';
  const terbaru = params.get('urut') !== 'terlama';
  const halaman = halamanDariUrl(params.get('hal'), Number.MAX_SAFE_INTEGER);
  const [kata, setKata] = useState(cari);
  const refDaftar = useRef(null);

  // Hasil muat ditandai kuncinya agar data lama tidak tampil saat tab/saringan berganti.
  const kunci = `${status}|${cari}|${terbaru}|${halaman}`;
  const [hasil, setHasil] = useState(null); // { kunci, d } | { kunci, galat }
  const [jumlahMenunggu, setJumlahMenunggu] = useState(null);

  useEffect(() => {
    let usang = false;
    const k = `${status}|${cari}|${terbaru}|${halaman}`;
    getDaftarAnggota({
      status_akun: status,
      cari,
      urut: terbaru ? 'terbaru' : 'terlama',
      page: halaman,
      limit: PER_HALAMAN,
    }).then(
      (d) => !usang && setHasil({ kunci: k, d }),
      (e) => !usang && setHasil({ kunci: k, galat: e.message }),
    );
    return () => {
      usang = true;
    };
  }, [status, cari, terbaru, halaman]);
  // Jumlah di tab Menunggu = seluruh antrean (tidak ikut kata cari).
  useEffect(() => {
    getDaftarAnggota({ status_akun: 'menunggu', page: 1, limit: 1 }).then(
      (d) => setJumlahMenunggu(d.meta.total),
      () => {},
    );
  }, []);

  const kini = hasil?.kunci === kunci ? hasil : null;
  const daftar = kini?.d?.data;
  const meta = kini?.d?.meta;
  const halamanTerakhir = meta?.total_halaman;
  const [judulKosong, subKosong] = KOSONG[status];

  // Mengubah saringan selalu kembali ke halaman 1 (?hal= dihapus).
  const ubah = (k, v) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    if (k !== 'hal') p.delete('hal');
    setParams(p, { replace: true });
  };
  const gantiHalaman = (n) => {
    ubah('hal', n > 1 ? String(n) : '');
    refDaftar.current?.scrollIntoView({ block: 'start' });
  };
  // ?hal= melewati halaman terakhir (mis. antrean berkurang setelah diperiksa) → halaman terakhir.
  useEffect(() => {
    if (halamanTerakhir && halaman > halamanTerakhir) {
      const p = new URLSearchParams(params);
      if (halamanTerakhir > 1) p.set('hal', String(halamanTerakhir));
      else p.delete('hal');
      setParams(p, { replace: true });
    }
  }, [halaman, halamanTerakhir, params, setParams]);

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
              onClick={() => {
                if (status === nilai) return;
                setKata('');
                setParams(nilai === 'menunggu' ? {} : { status: nilai });
              }}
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
        <div className="flex flex-wrap gap-2.5 md:ml-auto md:flex-nowrap">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ubah('cari', kata.trim());
            }}
            className="flex min-w-0 basis-full gap-2 md:basis-auto"
          >
            <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-white px-4 md:w-56 md:flex-none">
              <Search className="size-4 shrink-0 text-[#667085]" aria-hidden />
              <span className="sr-only">Cari pendaftaran</span>
              <input
                type="search"
                value={kata}
                onChange={(e) => setKata(e.target.value)}
                maxLength={100}
                placeholder="Cari nomor DF / nama"
                className="w-full bg-transparent text-base outline-none placeholder:text-[#667085] sm:text-sm"
              />
            </label>
            <button type="submit" className={cn(pill, warna.gelap, 'h-11 shrink-0 px-5')}>
              Cari
            </button>
          </form>
          <button
            type="button"
            onClick={() => ubah('urut', terbaru ? 'terlama' : '')}
            className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-white px-4 text-sm font-semibold text-[#101828] max-sm:w-11 max-sm:justify-center max-sm:px-0"
          >
            <ArrowDownUp className="size-4" aria-hidden />
            <span className="max-sm:sr-only">{terbaru ? 'Urut terbaru' : 'Urut terlama'}</span>
          </button>
        </div>
      </div>

      <section
        ref={refDaftar}
        className={cn(kartu, 'scroll-mt-4 py-2')}
        aria-label={TAB.find(([n]) => n === status)[1]}
      >
        {kini?.galat && (
          <div className="py-3">
            <Alert variant="error">{kini.galat}</Alert>
          </div>
        )}
        {!kini && (
          <p className="flex items-center gap-2 py-3 text-sm text-[#667085]">
            <Loader2 className="size-4 animate-spin" aria-hidden /> Memuat data…
          </p>
        )}
        {daftar?.length === 0 && halaman <= halamanTerakhir && (
          <div className="flex flex-col items-center px-4 py-16 text-center">
            <span className="flex size-14 items-center justify-center rounded-full border border-[#e4e7ec] text-[#0b5d2a]">
              <UserRound className="size-6" aria-hidden />
            </span>
            <p className="mt-4 font-heading font-bold text-[#101828]">
              {cari ? 'Tidak ada pendaftaran yang cocok' : judulKosong}
            </p>
            <p className="mt-1 max-w-sm text-sm text-[#667085]">
              {cari ? 'Coba kata kunci lain.' : subKosong}
            </p>
          </div>
        )}
        {daftar?.length > 0 && (
          <ul className="divide-y divide-[#e4e7ec]">
            {daftar.map((a) => (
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
        {daftar?.length > 0 && (
          <div className="border-t border-[#e4e7ec] pt-3 pb-1">
            <Paginasi
              halaman={Math.min(halaman, halamanTerakhir)}
              jumlah={meta.total}
              onGanti={gantiHalaman}
              satuan="pendaftaran"
              label="Halaman pendaftaran"
            />
          </div>
        )}
      </section>

      <p className="flex items-center gap-2.5 px-3 text-xs text-[#101828]">
        <Lock className="size-4 shrink-0 text-[#667085]" aria-hidden />
        NIK hanya ditampilkan tersamar. Foto KTP hanya terbuka saat memeriksa pendaftaran.
      </p>
    </div>
  );
}
