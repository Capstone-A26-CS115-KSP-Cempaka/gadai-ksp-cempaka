import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowDownUp, Clock, Filter, Inbox, Loader2, Search } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { formatRupiah, formatTanggal, formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import { kelasBarTabPonsel, kelasTabPonsel } from '@/features/anggota/Alur';
import { STATUS } from '@/features/anggota/pengajuan/status';
import { kartu, warna } from '../verifikasi/gaya';
import { DetailPengajuan } from './DetailPengajuan';
import { useParameter } from '../useParameter';
import { teksBarang } from './teks';

const HARI = 86_400_000;
// Diterima yang batas kedatangannya ≤ 1 hari lagi (sama dengan saringan backend, FR-20).
const akanKedaluwarsa = (p) =>
  p.status === 'diterima' && new Date(p.batas_kedatangan) <= new Date(Date.now() + HARI);

// Figma "04 Pengajuan Masuk": [kunci, label, cocok?, tampilkan jumlah?]
const TAB = [
  ['diajukan', 'Diajukan', (p) => p.status === 'diajukan', true],
  ['diterima', 'Diterima', (p) => p.status === 'diterima', true],
  ['selesai', 'Selesai', (p) => p.status === 'selesai', true],
  ['ditolak', 'Ditolak / Dibatalkan', (p) => ['ditolak', 'dibatalkan'].includes(p.status)],
  ['kedaluwarsa', 'Kedaluwarsa', (p) => p.status === 'kedaluwarsa'],
];
// Dari ubin Beranda; hanya muncul sebagai tab bila sedang dipilih.
const TAB_AKAN = ['akan_kedaluwarsa', 'Akan kedaluwarsa', akanKedaluwarsa, true];

// "Rp 2,27 jt" seperti kolom MIN – MAKS di Figma.
const ringkas = new Intl.NumberFormat('id-ID', {
  notation: 'compact',
  maximumFractionDigits: 2,
});

// shortcut: semua pengajuan diambil sekali lalu disaring di browser (angka tab, cari, jenis);
// pindah ke saringan + paginasi backend bila datanya sudah ribuan.
const ambilSemua = () => api.get('/pengajuan').then((r) => r.data);
const ambilDetail = (kode) => api.get(`/pengajuan/${kode}`).then((r) => r.data);
const kirimReview = (kode, body) =>
  api.patch(`/pengajuan/${kode}/review`, body).then((r) => r.data);

const muat = <Loader2 className="mx-auto size-6 animate-spin text-[#667085]" aria-label="Memuat" />;

/** Judul topbar: daftar (Figma 04), Review (16), atau Peninjauan Barang (05). */
function judulHalaman(kode, d) {
  if (!kode) return ['Pengajuan Masuk', 'Tinjau pengajuan, periksa barang, lalu simpan transaksi'];
  if (!d || d.kode !== kode) return ['Pengajuan', kode];
  const siapa = `${d.anggota?.nama_sesuai_ktp} (${d.anggota?.kode_anggota})`;
  return d.status === 'diterima'
    ? ['Peninjauan Barang', `${kode}, ${siapa}`]
    : ['Review Pengajuan', `${kode}, ${siapa}, diajukan ${formatTanggal(d.diajukan_pada)}`];
}

/**
 * FR-35/36 sisi pengurus: daftar pengajuan (Figma 04), lalu detail sebagai layar sendiri:
 * review terima/tolak (Figma 16) dan peninjauan barang di kantor (Figma 05).
 */
export function PengajuanPage() {
  const param = useParameter();
  const { kode } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? 'diajukan';
  const [cari, setCari] = useState('');
  const [jenis, setJenis] = useState('');
  const [terbaru, setTerbaru] = useState(false);

  const [semua, setSemua] = useState(null);
  const [galatDaftar, setGalatDaftar] = useState('');
  const [detail, setDetail] = useState(null);
  const [galatDetail, setGalatDetail] = useState('');
  const [pesan, setPesan] = useState('');
  useJudul(...judulHalaman(kode, detail));

  const muatDaftar = useCallback(() => {
    ambilSemua().then(
      (d) => {
        setGalatDaftar('');
        setSemua(d.pengajuan);
      },
      (e) => setGalatDaftar(e.message),
    );
  }, []);
  useEffect(muatDaftar, [muatDaftar]);

  const tabTampil = status === TAB_AKAN[0] ? [...TAB, TAB_AKAN] : TAB;
  const [, labelTab, cocokTab] = tabTampil.find(([k]) => k === status) ?? TAB[0];
  const daftarJenis = [...new Set((semua ?? []).map((p) => p.jenis))].sort();
  const kata = cari.trim().toLowerCase();
  const daftar =
    semua &&
    semua
      .filter(cocokTab)
      .filter((p) => !jenis || p.jenis === jenis)
      .filter(
        (p) =>
          !kata ||
          [p.kode, p.nama_barang, p.anggota?.nama_sesuai_ktp, p.anggota?.kode_anggota].some((t) =>
            t?.toLowerCase().includes(kata),
          ),
      )
      .sort((a, b) => (new Date(a.diajukan_pada) - new Date(b.diajukan_pada)) * (terbaru ? -1 : 1));

  useEffect(() => {
    if (!kode) return;
    ambilDetail(kode).then(
      (d) => {
        setGalatDetail('');
        setDetail(d);
      },
      (e) => setGalatDetail(e.message),
    );
  }, [kode]);

  const bukaDetail = () => setDetail(null);
  const keDaftar = { pathname: '/pengurus/pengajuan', search: params.toString() };

  // Galat dilempar ulang supaya kartu Keputusan menampilkannya.
  async function review(body) {
    const hasil = await kirimReview(kode, body);
    setPesan(
      body.aksi === 'terima'
        ? `${hasil.kode} diterima. Batas kedatangan ${formatTanggalJam(hasil.batas_kedatangan)}.`
        : `${hasil.kode} ditolak.`,
    );
    muatDaftar();
    navigate(keDaftar);
  }

  return (
    <div className="space-y-5">
      {pesan && <Alert variant="success">{pesan}</Alert>}

      {!kode && (
        <div className="space-y-4">
          {/* HP (Figma MS-07): cari + urut sebaris, saring jenis di bawahnya. */}
          <div className="flex flex-col gap-2.5 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] sm:flex-row sm:items-center">
            <label className="flex h-11 items-center gap-2 rounded-full bg-white px-4 sm:w-64">
              <Search className="size-4 shrink-0 text-[#667085]" aria-hidden />
              <span className="sr-only">Cari pengajuan</span>
              <input
                type="search"
                value={cari}
                onChange={(e) => setCari(e.target.value)}
                placeholder="Cari nomor PG / nama"
                className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[#667085] sm:text-sm"
              />
            </label>
            <label className="relative flex h-11 items-center gap-2 rounded-full bg-white pr-4 pl-4 text-sm font-semibold text-[#101828] max-sm:col-span-2 max-sm:row-start-2 max-sm:h-9 max-sm:w-fit max-sm:px-3 max-sm:text-xs">
              <Filter className="size-4 shrink-0" aria-hidden />
              <span className="sr-only">Jenis barang</span>
              <select
                value={jenis}
                onChange={(e) => setJenis(e.target.value)}
                className="appearance-none bg-transparent outline-none"
              >
                <option value="">Semua jenis barang</option>
                {daftarJenis.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => setTerbaru((t) => !t)}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-white px-4 text-sm font-semibold text-[#101828] max-sm:w-11 max-sm:px-0 sm:ml-auto"
            >
              <ArrowDownUp className="size-4" aria-hidden />
              <span className="max-sm:sr-only">
                {terbaru ? 'Urut terbaru lebih dulu' : 'Urut terlama lebih dulu'}
              </span>
            </button>
          </div>

          <div
            role="tablist"
            className={cn(
              'flex w-fit max-w-full gap-1 overflow-x-auto rounded-full bg-white p-1',
              kelasBarTabPonsel,
            )}
          >
            {tabTampil.map(([nilai, label, cocok, angka]) => (
              <button
                key={nilai}
                type="button"
                role="tab"
                aria-selected={status === nilai}
                onClick={() => setParams(nilai === 'diajukan' ? {} : { status: nilai })}
                className={cn(
                  'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold whitespace-nowrap',
                  kelasTabPonsel,
                  status === nilai ? warna.gelap : 'text-[#667085]',
                )}
              >
                {label}
                {angka && semua && (
                  <span
                    className={cn(
                      'rounded-full px-1.5 text-xs',
                      status === nilai ? 'bg-[#b6f24a] text-[#0e2a1a]' : 'bg-[#f5f7f6]',
                    )}
                  >
                    {semua.filter(cocok).length}
                  </span>
                )}
              </button>
            ))}
          </div>

          <section className={cn(kartu, 'py-2')} aria-label={`Pengajuan ${labelTab}`}>
            {galatDaftar && (
              <div className="py-3">
                <Alert variant="error">{galatDaftar}</Alert>
              </div>
            )}
            {!daftar && !galatDaftar && <div className="py-6">{muat}</div>}
            {daftar?.length === 0 && (
              <div className="flex flex-col items-center px-4 py-16 text-center">
                <span className="flex size-14 items-center justify-center rounded-full border border-[#e4e7ec] text-[#0b5d2a]">
                  <Inbox className="size-6" aria-hidden />
                </span>
                <p className="mt-4 font-heading font-bold text-[#101828]">
                  {kata || jenis
                    ? 'Tidak ada pengajuan yang cocok'
                    : status === 'diajukan'
                      ? 'Belum ada pengajuan masuk'
                      : `Belum ada pengajuan ${labelTab.toLowerCase()}`}
                </p>
                <p className="mt-1 max-w-sm text-sm text-[#667085]">
                  {kata || jenis
                    ? 'Coba kata kunci atau jenis barang lain.'
                    : 'Pengajuan gadai dari anggota akan muncul di sini, diurutkan dari yang terlama.'}
                </p>
              </div>
            )}
            {daftar?.length > 0 && (
              <ul className="divide-y divide-[#e4e7ec]">
                {daftar.map((p) => (
                  <li
                    key={p.kode}
                    className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 max-sm:flex-col max-sm:items-stretch max-sm:py-4 sm:flex-nowrap"
                  >
                    <div className="min-w-0 flex-1 basis-full max-sm:order-1 max-sm:basis-auto sm:basis-auto">
                      <p className="truncate font-semibold text-[#101828]">
                        {p.anggota?.nama_sesuai_ktp}, {p.kode}
                      </p>
                      <p className="truncate text-xs text-[#667085]">
                        {p.jenis}, {teksBarang(p)}
                      </p>
                    </div>
                    <div className="min-w-0 flex-1 max-sm:order-3 max-sm:pt-1 sm:w-44 sm:flex-none">
                      <p className="text-sm font-medium text-[#101828]">
                        Diminta {formatRupiah(p.pinjaman_diminta)}
                      </p>
                      <p className="text-xs text-[#667085]">
                        Rentang Rp {ringkas.format(p.pinjaman_min)} –{' '}
                        {ringkas.format(p.pinjaman_maks)}
                      </p>
                    </div>
                    <span className="w-28 shrink-0 max-md:hidden max-sm:order-2 max-sm:-mt-1 max-sm:block max-sm:w-auto">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full py-1 pr-3 pl-2.5 text-xs font-semibold',
                          STATUS[p.status]?.kelas,
                        )}
                      >
                        <span className="size-1.5 rounded-full bg-current" aria-hidden />
                        {STATUS[p.status]?.label ?? p.status}
                      </span>
                    </span>
                    <Link
                      to={{
                        pathname: `/pengurus/pengajuan/${p.kode}`,
                        search: params.toString(),
                      }}
                      onClick={bukaDetail}
                      className={cn(
                        'inline-flex h-10 shrink-0 items-center rounded-full px-5 text-sm font-semibold max-sm:order-4 max-sm:h-12 max-sm:justify-center',
                        ['diajukan', 'diterima'].includes(p.status) ? warna.lime : warna.soft,
                      )}
                    >
                      {['diajukan', 'diterima'].includes(p.status) ? 'Tinjau' : 'Lihat'}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <p className="flex items-start gap-2.5 rounded-2xl bg-[#e8f0fe] px-4 py-3 text-sm text-[#101828]">
            <Clock className="mt-0.5 size-4 shrink-0 text-[#2563eb]" aria-hidden />
            Anggota yang pengajuannya diterima perlu datang dalam {param.batas_kedatangan_hari ??
              7}{' '}
            hari; lewat dari itu pengajuan otomatis kedaluwarsa.
          </p>
        </div>
      )}

      {kode && (
        <>
          {galatDetail && <Alert variant="error">{galatDetail}</Alert>}
          {!detail && !galatDetail && muat}
          {detail && (
            <DetailPengajuan
              p={detail}
              kembali={keDaftar}
              onReview={review}
              onPeninjauanSelesai={(hasil) => {
                // {selesai} = tombol "Kembali ke daftar" di nota; tanpa transaksi = barang ditolak.
                if (hasil.selesai) return navigate(keDaftar);
                muatDaftar();
                if (!hasil.transaksi) {
                  setPesan(`${detail.kode} ditolak setelah cek fisik.`);
                  navigate(keDaftar);
                }
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
