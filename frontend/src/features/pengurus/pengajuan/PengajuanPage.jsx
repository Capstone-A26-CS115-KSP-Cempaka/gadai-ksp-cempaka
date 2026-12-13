import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowDownUp, Clock, Inbox, Loader2, Search } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { formatRupiah, formatTanggal, formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import { kelasBarTabPonsel, kelasTabPonsel } from '@/features/anggota/Alur';
import { STATUS } from '@/features/anggota/pengajuan/status';
import { kartu, pill, warna } from '../verifikasi/gaya';
import { halamanDariUrl, PER_HALAMAN } from '../pemantauan/halaman';
import { Paginasi } from '../pemantauan/Paginasi';
import { SaringanGadai } from '../SaringanGadai';
import { DetailPengajuan } from './DetailPengajuan';
import { useParameter } from '../useParameter';
import { teksBarang } from './teks';

// Figma "04 Pengajuan Masuk": [kunci di URL, label, status di server, tampilkan jumlah?].
// Angkanya dari meta.jumlah server (tidak ikut tersaring cari/jenis).
const TAB = [
  ['diajukan', 'Diajukan', 'diajukan', true],
  ['diterima', 'Diterima', 'diterima', true],
  ['selesai', 'Selesai', 'selesai', true],
  ['ditolak', 'Ditolak / Dibatalkan', 'ditolak_dibatalkan'],
  ['kedaluwarsa', 'Kedaluwarsa', 'kedaluwarsa'],
];
// Dari ubin Beranda: Diterima yang batas kedatangannya ≤ 1 hari lagi (FR-20); hanya muncul
// sebagai tab bila sedang dipilih.
const TAB_AKAN = ['akan_kedaluwarsa', 'Akan kedaluwarsa', 'akan_kedaluwarsa', true];

// "Rp 2,27 jt" seperti kolom MIN – MAKS di Figma.
const ringkas = new Intl.NumberFormat('id-ID', {
  notation: 'compact',
  maximumFractionDigits: 2,
});

const ambilDaftar = (params) => api.get('/pengajuan', { params }).then((r) => r.data);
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
 * Daftar per halaman dari server, aturannya sama dengan Pemantauan: 20 per halaman, tab/cari/
 * jenis/urutan/halaman di URL (?status=, ?cari=, ?jenis=, ?urut=, ?hal=) supaya kembali dari
 * detail tetap di halaman yang sama, dan mengubah saringan kembali ke halaman 1.
 */
export function PengajuanPage() {
  const param = useParameter();
  const { kode } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tabTampil = params.get('status') === TAB_AKAN[0] ? [...TAB, TAB_AKAN] : TAB;
  const [status, labelTab, statusServer] =
    tabTampil.find(([k]) => k === params.get('status')) ?? TAB[0];
  const cari = params.get('cari') ?? '';
  const jenis = params.get('jenis') ?? '';
  const terbaru = params.get('urut') === 'terbaru';
  // Batas atas dari server (meta.total_halaman) baru diketahui setelah dimuat.
  const halaman = halamanDariUrl(params.get('hal'), Number.MAX_SAFE_INTEGER);
  const [kata, setKata] = useState(cari);
  const refDaftar = useRef(null);

  const [hasil, setHasil] = useState(null); // { kunci, d } | { kunci, galat }
  const [muatUlang, setMuatUlang] = useState(0);
  const [detail, setDetail] = useState(null);
  const [galatDetail, setGalatDetail] = useState('');
  const [pesan, setPesan] = useState('');
  useJudul(...judulHalaman(kode, detail));

  const kunci = `${statusServer}|${cari}|${jenis}|${terbaru}|${halaman}`;
  useEffect(() => {
    let usang = false;
    const k = `${statusServer}|${cari}|${jenis}|${terbaru}|${halaman}`;
    ambilDaftar({
      status: statusServer,
      cari: cari || undefined,
      jenis_barang_id: jenis || undefined,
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
  }, [statusServer, cari, jenis, terbaru, halaman, muatUlang]);
  const muatDaftar = useCallback(() => setMuatUlang((n) => n + 1), []);
  // Hasil saringan lama tidak ditampilkan saat saringan baru dimuat; saat dimuat ulang setelah
  // review, daftar lama tetap tampil sampai yang baru datang.
  const kini = hasil?.kunci === kunci ? hasil : null;
  const daftar = kini?.d?.pengajuan;
  const meta = kini?.d?.meta;
  const halamanTerakhir = meta?.total_halaman;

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
  // ?hal= melewati halaman terakhir (mis. daftar menyusut setelah review) → halaman terakhir.
  useEffect(() => {
    if (!kode && halamanTerakhir && halaman > halamanTerakhir) {
      const p = new URLSearchParams(params);
      if (halamanTerakhir > 1) p.set('hal', String(halamanTerakhir));
      else p.delete('hal');
      setParams(p, { replace: true });
    }
  }, [kode, halaman, halamanTerakhir, params, setParams]);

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
          <div className="flex flex-col gap-2.5 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto] sm:flex-row sm:flex-wrap sm:items-center">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                ubah('cari', kata.trim());
              }}
              className="flex min-w-0 gap-2 sm:w-80"
            >
              <label className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-white px-4">
                <Search className="size-4 shrink-0 text-[#667085]" aria-hidden />
                <span className="sr-only">Cari nomor PG, barang, nama, atau kode anggota</span>
                <input
                  type="search"
                  value={kata}
                  onChange={(e) => setKata(e.target.value)}
                  maxLength={100}
                  placeholder="Cari nomor PG / nama"
                  className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[#667085] sm:text-sm"
                />
              </label>
              <button type="submit" className={cn(pill, warna.gelap, 'h-11 px-5')}>
                Cari
              </button>
            </form>
            <div className="max-sm:col-span-2 max-sm:row-start-2">
              <SaringanGadai
                jenis={jenis}
                onJenis={(v) => ubah('jenis', v)}
                kelas="min-h-11 text-sm font-semibold text-[#101828] max-sm:min-h-9 max-sm:text-xs"
              />
            </div>
            <button
              type="button"
              onClick={() => ubah('urut', terbaru ? '' : 'terbaru')}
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
            {tabTampil.map(([nilai, label, server, angka]) => (
              <button
                key={nilai}
                type="button"
                role="tab"
                aria-selected={status === nilai}
                onClick={() =>
                  status !== nilai && ubah('status', nilai === 'diajukan' ? '' : nilai)
                }
                className={cn(
                  'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-sm font-semibold whitespace-nowrap',
                  kelasTabPonsel,
                  status === nilai ? warna.gelap : 'text-[#667085]',
                )}
              >
                {label}
                {angka && meta && (
                  <span
                    className={cn(
                      'rounded-full px-1.5 text-xs',
                      status === nilai ? 'bg-[#b6f24a] text-[#0e2a1a]' : 'bg-[#f5f7f6]',
                    )}
                  >
                    {meta.jumlah[server]}
                  </span>
                )}
              </button>
            ))}
          </div>

          <section
            ref={refDaftar}
            className={cn(kartu, 'scroll-mt-4 py-2')}
            aria-label={`Pengajuan ${labelTab}`}
          >
            {kini?.galat && (
              <div className="py-3">
                <Alert variant="error">{kini.galat}</Alert>
              </div>
            )}
            {!kini && <div className="py-6">{muat}</div>}
            {daftar?.length === 0 && halaman <= halamanTerakhir && (
              <div className="flex flex-col items-center px-4 py-16 text-center">
                <span className="flex size-14 items-center justify-center rounded-full border border-[#e4e7ec] text-[#0b5d2a]">
                  <Inbox className="size-6" aria-hidden />
                </span>
                <p className="mt-4 font-heading font-bold text-[#101828]">
                  {cari || jenis
                    ? 'Tidak ada pengajuan yang cocok'
                    : status === 'diajukan'
                      ? 'Belum ada pengajuan masuk'
                      : `Belum ada pengajuan ${labelTab.toLowerCase()}`}
                </p>
                <p className="mt-1 max-w-sm text-sm text-[#667085]">
                  {cari || jenis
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
            {daftar?.length > 0 && (
              <div className="pt-1 pb-2">
                <Paginasi
                  halaman={Math.min(halaman, halamanTerakhir)}
                  jumlah={meta.total}
                  onGanti={gantiHalaman}
                  satuan="pengajuan"
                  label="Halaman daftar pengajuan"
                />
              </div>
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
