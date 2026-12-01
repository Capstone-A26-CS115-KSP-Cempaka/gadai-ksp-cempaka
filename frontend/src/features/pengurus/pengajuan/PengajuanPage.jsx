import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Info, Loader2, Search } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { formatRupiah, formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import { STATUS } from '@/features/anggota/pengajuan/status';
import { kartu, pill, warna } from '../verifikasi/gaya';
import { PanelPeninjauan } from './PanelPeninjauan';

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

/**
 * FR-35 sisi pengurus: daftar pengajuan (Figma 04) + review terima/tolak dan peninjauan barang.
 * Daftar dan detail tampil bergantian (detail = layar sendiri seperti Figma 16).
 */
export function PengajuanPage() {
  useJudul('Pengajuan Masuk', 'Tinjau pengajuan, periksa barang, lalu simpan transaksi');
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
  const [tolak, setTolak] = useState(false);
  const [alasan, setAlasan] = useState('');
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const [pesan, setPesan] = useState('');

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

  const bukaDetail = () => {
    setDetail(null);
    setTolak(false);
    setAlasan('');
    setGalat('');
  };

  async function review(body) {
    setProses(true);
    setGalat('');
    try {
      const hasil = await kirimReview(kode, body);
      setPesan(
        body.aksi === 'terima'
          ? `${hasil.kode} diterima. Batas kedatangan ${formatTanggalJam(hasil.batas_kedatangan)}.`
          : `${hasil.kode} ditolak.`,
      );
      muatDaftar();
      navigate({ pathname: '/pengurus/pengajuan', search: params.toString() });
    } catch (e) {
      setGalat(e.details?.[0]?.message ?? e.message);
    } finally {
      setProses(false);
    }
  }

  const alasanValid = alasan.trim().length >= 5;
  const baris = detail && [
    ['Jenis / merek', `${detail.jenis} · ${detail.merek}`],
    ['Jumlah', `${detail.jumlah} ${detail.satuan ?? ''}`],
    ['Tahun', detail.tahun_barang ?? '-'],
    ['Nilai acuan', `${formatRupiah(detail.nilai_acuan)} (${detail.sumber_acuan})`],
    [
      'Rentang pinjaman',
      `${formatRupiah(detail.pinjaman_min)} – ${formatRupiah(detail.pinjaman_maks)}`,
    ],
    ['Diminta', formatRupiah(detail.pinjaman_diminta)],
    ['Estimasi bunga / bulan', formatRupiah(detail.estimasi_bunga)],
    ['Diajukan', formatTanggalJam(detail.diajukan_pada)],
  ];

  return (
    <div className="space-y-5">
      {pesan && <Alert variant="success">{pesan}</Alert>}

      {!kode && (
        <div className="space-y-5">
          <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center">
            <div
              role="tablist"
              className="flex gap-1 overflow-x-auto rounded-full bg-white p-1 xl:shrink-0"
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
            <div className="flex flex-1 flex-col gap-2.5 sm:flex-row xl:justify-end">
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
              Anggota yang pengajuannya diterima perlu datang dalam 7 hari; lewat dari itu pengajuan
              otomatis kedaluwarsa. Estimasi hanya perkiraan — pinjaman akhir ditentukan saat barang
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
                <div className="hidden h-10 items-center gap-3 border-b border-[#e4e7ec] bg-[#f5f7f6] px-4 text-xs font-semibold tracking-[0.6px] text-[#667085] lg:flex">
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
                        <span className="w-28 shrink-0 text-sm font-semibold text-[#0b5d2a] max-lg:hidden">
                          {p.kode}
                        </span>
                        <span className="min-w-0 flex-1 text-sm font-medium">
                          <span className="block truncate text-[#101828]">
                            <span className="lg:hidden">{p.nama_barang}</span>
                            <span className="max-lg:hidden">{p.anggota?.nama_sesuai_ktp}</span>
                          </span>
                          <span className="block truncate text-xs text-[#667085]">
                            <span className="lg:hidden">
                              {p.kode} · {p.anggota?.nama_sesuai_ktp}
                            </span>
                            <span className="max-lg:hidden">{p.anggota?.kode_anggota}</span>
                          </span>
                        </span>
                        <span className="w-44 shrink-0 text-sm font-medium max-lg:hidden">
                          <span className="block truncate text-[#101828]">{p.nama_barang}</span>
                          <span className="block truncate text-xs text-[#667085]">
                            {p.deskripsi}
                          </span>
                        </span>
                        <span className="shrink-0 text-sm font-medium text-[#101828] lg:w-28">
                          {formatRupiah(p.pinjaman_diminta)}
                        </span>
                        <span className="w-36 shrink-0 text-sm font-medium max-lg:hidden">
                          <span className="block text-[#101828]">{rentang(p)}</span>
                          <span className="block text-xs text-[#667085]">
                            acuan Rp {ringkas.format(p.nilai_acuan)} · {p.persen}%
                          </span>
                        </span>
                        <span className="w-24 shrink-0 max-lg:hidden">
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
                        <span className="w-20 shrink-0 max-lg:hidden">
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
                          className="size-4 shrink-0 text-[#667085] lg:hidden"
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
        <div>
          <section className={cn(kartu, 'mx-auto w-full max-w-2xl space-y-4')}>
            <Link
              to={{ pathname: '/pengurus/pengajuan', search: params.toString() }}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[#667085]"
            >
              <ArrowLeft className="size-4" aria-hidden /> Kembali
            </Link>
            {galatDetail && <Alert variant="error">{galatDetail}</Alert>}
            {!detail && !galatDetail && muat}
            {detail && (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-heading text-lg font-bold text-[#101828]">
                      {detail.nama_barang}
                    </h2>
                    <p className="text-xs text-[#667085]">
                      {detail.kode} · {detail.anggota?.kode_anggota} ·{' '}
                      {detail.anggota?.nama_sesuai_ktp}
                    </p>
                  </div>
                  <span
                    className={cn(
                      'shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold',
                      STATUS[detail.status]?.kelas,
                    )}
                  >
                    {STATUS[detail.status]?.label ?? detail.status}
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                  {baris.map(([k, v]) => (
                    <div key={k} className="min-w-0">
                      <dt className="text-xs text-[#667085]">{k}</dt>
                      <dd className="font-medium break-words text-[#101828]">{v}</dd>
                    </div>
                  ))}
                </dl>
                <div>
                  <p className="text-xs text-[#667085]">Deskripsi</p>
                  <p className="text-sm text-[#101828]">{detail.deskripsi}</p>
                </div>
                {detail.alasan_tolak && (
                  <Alert variant="error">Alasan ditolak: {detail.alasan_tolak}</Alert>
                )}
                {detail.batas_kedatangan && (
                  <p className="text-sm text-[#101828]">
                    Batas kedatangan: {formatTanggalJam(detail.batas_kedatangan)}
                  </p>
                )}

                {detail.status === 'diterima' && (
                  <PanelPeninjauan
                    key={detail.kode}
                    pengajuan={detail}
                    onSelesai={(hasil) => {
                      muatDaftar();
                      if (!hasil.transaksi) {
                        setPesan(`${detail.kode} ditolak setelah cek fisik.`);
                        navigate({ pathname: '/pengurus/pengajuan', search: params.toString() });
                      }
                    }}
                  />
                )}

                {detail.status === 'diajukan' && (
                  <div className="space-y-2">
                    {tolak && (
                      <>
                        <label
                          htmlFor="alasan"
                          className="block text-xs font-semibold text-[#101828]"
                        >
                          Alasan penolakan (wajib)
                        </label>
                        <textarea
                          id="alasan"
                          rows={3}
                          maxLength={200}
                          value={alasan}
                          onChange={(e) => setAlasan(e.target.value)}
                          placeholder="Contoh: Foto barang buram, mohon ajukan ulang dengan foto yang jelas."
                          className="w-full rounded-xl border-[1.5px] border-[#e4e7ec] px-3 py-2.5 text-base outline-none focus:border-[#059638] sm:text-sm"
                        />
                        {!alasanValid && (
                          <p className="text-xs text-[#667085]">Tulis alasan minimal 5 karakter.</p>
                        )}
                      </>
                    )}
                    {galat && <Alert variant="error">{galat}</Alert>}
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        onClick={() => setTolak(!tolak)}
                        disabled={proses}
                        className={cn(pill, warna.soft)}
                      >
                        {tolak ? 'Batal' : 'Tolak'}
                      </button>
                      {tolak ? (
                        <button
                          onClick={() => review({ aksi: 'tolak', alasan: alasan.trim() })}
                          disabled={!alasanValid || proses}
                          className={cn(pill, warna.danger, 'px-3')}
                        >
                          {proses && <Loader2 className="size-4 animate-spin" aria-hidden />}
                          Tolak Pengajuan
                        </button>
                      ) : (
                        <button
                          onClick={() => review({ aksi: 'terima' })}
                          disabled={proses}
                          className={cn(pill, warna.lime)}
                        >
                          {proses && <Loader2 className="size-4 animate-spin" aria-hidden />}
                          Terima
                        </button>
                      )}
                    </div>
                    {!tolak && (
                      <p className="text-xs text-[#667085]">
                        Terima = anggota diminta membawa barang ke kantor sebelum batas kedatangan.
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
