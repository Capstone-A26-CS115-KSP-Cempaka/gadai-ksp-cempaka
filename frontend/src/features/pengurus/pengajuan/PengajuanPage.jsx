import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ChevronRight, Info, Loader2, Search } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { formatRupiah, formatTanggal, formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import { STATUS } from '@/features/anggota/pengajuan/status';
import { kartu, warna } from '../verifikasi/gaya';
import { DetailPengajuan } from './DetailPengajuan';
import { useParameter } from '../useParameter';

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
const rentang = (p) => `Rp ${ringkas.format(p.pinjaman_min)} – ${ringkas.format(p.pinjaman_maks)}`;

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
    ? ['Peninjauan Barang', `${kode} · ${siapa}`]
    : ['Review Pengajuan', `${kode} · ${siapa} · diajukan ${formatTanggal(d.diajukan_pada)}`];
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
      .sort((a, b) => new Date(a.diajukan_pada) - new Date(b.diajukan_pada)); // terlama dulu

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
        <div className="space-y-5">
          <div className="flex flex-col gap-2.5 2xl:flex-row 2xl:items-center">
            <div
              role="tablist"
              className="flex flex-wrap gap-1 rounded-3xl bg-white p-1 sm:flex-nowrap sm:overflow-x-auto sm:rounded-full xl:shrink-0"
            >
              {tabTampil.map(([nilai, label, cocok, angka]) => (
                <button
                  key={nilai}
                  type="button"
                  role="tab"
                  aria-selected={status === nilai}
                  onClick={() => setParams(nilai === 'diajukan' ? {} : { status: nilai })}
                  className={cn(
                    'inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold whitespace-nowrap',
                    status === nilai ? warna.gelap : 'text-[#667085]',
                  )}
                >
                  {label}
                  {angka && semua && (
                    <span
                      className={cn(
                        'rounded-full px-1.5',
                        status === nilai ? 'bg-[#99ff00] text-[#0e2a1a]' : 'bg-[#f5f7f6]',
                      )}
                    >
                      {semua.filter(cocok).length}
                    </span>
                  )}
                </button>
              ))}
            </div>
            <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:justify-end">
              <label className="flex h-11 items-center gap-2 rounded-full bg-white pl-3.5 sm:w-60">
                <Search className="size-4 shrink-0 text-[#667085]" aria-hidden />
                <span className="sr-only">Cari pengajuan</span>
                <input
                  type="search"
                  value={cari}
                  onChange={(e) => setCari(e.target.value)}
                  placeholder="Cari nomor PG / nama"
                  className="min-w-0 flex-1 bg-transparent pr-3.5 text-base outline-none placeholder:text-[#667085] sm:text-sm"
                />
              </label>
              <label className="sr-only" htmlFor="saring-jenis">
                Jenis barang
              </label>
              <select
                id="saring-jenis"
                value={jenis}
                onChange={(e) => setJenis(e.target.value)}
                className="h-11 rounded-full border border-[#e4e7ec] bg-white px-3.5 text-xs font-semibold text-[#101828]"
              >
                <option value="">Semua jenis barang</option>
                {daftarJenis.map((j) => (
                  <option key={j} value={j}>
                    {j}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-2xl bg-[#e8f0fe] px-4 py-3 text-sm text-[#101828]">
            <Info className="mt-0.5 size-4.5 shrink-0 text-[#2563eb]" aria-hidden />
            <p>
              Anggota yang pengajuannya diterima perlu datang dalam{' '}
              {param.batas_kedatangan_hari ?? 7} hari; lewat dari itu pengajuan otomatis
              kedaluwarsa. Estimasi hanya perkiraan — pinjaman akhir ditentukan saat barang
              diperiksa.
            </p>
          </div>

          <section className={cn(kartu, 'space-y-3.5')} aria-label={`Pengajuan ${labelTab}`}>
            <div className="flex items-center">
              <h2 className="flex-1 font-heading text-base font-bold text-[#101828]">{labelTab}</h2>
              <p className="text-xs font-medium text-[#667085]">Urut terlama lebih dulu</p>
            </div>
            {galatDaftar && <Alert variant="error">{galatDaftar}</Alert>}
            {!daftar && !galatDaftar && muat}
            {daftar?.length === 0 && (
              <p className="py-6 text-center text-sm text-[#667085]">Tidak ada pengajuan.</p>
            )}
            {daftar?.length > 0 && (
              <div className="overflow-hidden rounded-2xl border border-[#e4e7ec]">
                <div className="hidden h-10 items-center gap-3 border-b border-[#e4e7ec] bg-[#f5f7f6] px-4 text-xs font-semibold tracking-[0.6px] text-[#667085] xl:flex">
                  <span className="w-28 shrink-0">NO. PG</span>
                  <span className="min-w-0 flex-1">ANGGOTA</span>
                  <span className="w-44 shrink-0">BARANG</span>
                  <span className="w-28 shrink-0">DIMINTA</span>
                  <span className="w-36 shrink-0">MIN – MAKS</span>
                  <span className="w-24 shrink-0">STATUS</span>
                  <span className="w-20 shrink-0" />
                </div>
                <ul className="divide-y divide-[#e4e7ec]">
                  {daftar.map((p, i) => (
                    <li key={p.kode}>
                      <Link
                        to={{
                          pathname: `/pengurus/pengajuan/${p.kode}`,
                          search: params.toString(),
                        }}
                        onClick={bukaDetail}
                        className="flex min-h-14.5 items-center gap-3 px-4 py-2.5 hover:bg-[#f9faf9]"
                      >
                        <span className="w-28 shrink-0 text-sm font-semibold text-[#0b5d2a] max-xl:hidden">
                          {p.kode}
                        </span>
                        <span className="min-w-0 flex-1 text-sm font-medium">
                          <span className="block truncate text-[#101828]">
                            <span className="xl:hidden">{p.nama_barang}</span>
                            <span className="max-xl:hidden">{p.anggota?.nama_sesuai_ktp}</span>
                          </span>
                          <span className="block truncate text-xs text-[#667085]">
                            <span className="xl:hidden">
                              {p.kode} · {p.anggota?.nama_sesuai_ktp}
                            </span>
                            <span className="max-xl:hidden">{p.anggota?.kode_anggota}</span>
                          </span>
                        </span>
                        <span className="w-44 shrink-0 text-sm font-medium max-xl:hidden">
                          <span className="block truncate text-[#101828]">{p.nama_barang}</span>
                          <span className="block truncate text-xs text-[#667085]">
                            {p.deskripsi}
                          </span>
                        </span>
                        <span className="shrink-0 text-sm font-medium text-[#101828] xl:w-28">
                          {formatRupiah(p.pinjaman_diminta)}
                        </span>
                        <span className="w-36 shrink-0 text-sm font-medium max-xl:hidden">
                          <span className="block text-[#101828]">{rentang(p)}</span>
                          <span className="block text-xs text-[#667085]">
                            acuan Rp {ringkas.format(p.nilai_acuan)} · {p.persen}%
                          </span>
                        </span>
                        <span className="w-24 shrink-0 max-xl:hidden">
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
                        <span className="w-20 shrink-0 max-xl:hidden">
                          <span
                            className={cn(
                              'inline-flex h-8.5 items-center rounded-full px-3.5 text-xs font-semibold',
                              i === 0 && status === 'diajukan' ? warna.lime : warna.soft,
                            )}
                          >
                            Tinjau
                          </span>
                        </span>
                        <ChevronRight
                          className="size-4 shrink-0 text-[#667085] xl:hidden"
                          aria-hidden
                        />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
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
