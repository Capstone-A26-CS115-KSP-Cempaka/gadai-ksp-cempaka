import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ChevronRight, Loader2 } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { formatRupiah, formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import { STATUS } from '@/features/anggota/pengajuan/status';
import { kartu, pill, warna } from '../verifikasi/gaya';
import { PanelPeninjauan } from './PanelPeninjauan';

const TAB = [
  ['diajukan', 'Menunggu review'],
  ['diterima', 'Menunggu kedatangan'],
  ['ditolak', 'Ditolak'],
];

const ambilDaftar = (status) => api.get('/pengajuan', { params: { status } }).then((r) => r.data);
const ambilDetail = (kode) => api.get(`/pengajuan/${kode}`).then((r) => r.data);
const kirimReview = (kode, body) =>
  api.patch(`/pengajuan/${kode}/review`, body).then((r) => r.data);

const muat = <Loader2 className="mx-auto size-6 animate-spin text-[#667085]" aria-label="Memuat" />;

/** FR-35 sisi pengurus: daftar pengajuan + review terima/tolak. Ponsel: daftar dan detail dua layar. */
export function PengajuanPage() {
  const { kode } = useParams();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? 'diajukan';

  const [daftar, setDaftar] = useState(null);
  const [galatDaftar, setGalatDaftar] = useState('');
  const [detail, setDetail] = useState(null);
  const [galatDetail, setGalatDetail] = useState('');
  const [tolak, setTolak] = useState(false);
  const [alasan, setAlasan] = useState('');
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const [pesan, setPesan] = useState('');

  const muatDaftar = useCallback(() => {
    ambilDaftar(status).then(
      (d) => {
        setGalatDaftar('');
        setDaftar(d.pengajuan);
      },
      (e) => setGalatDaftar(e.message),
    );
  }, [status]);
  useEffect(muatDaftar, [muatDaftar]);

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
        body.keputusan === 'terima'
          ? `${hasil.kode} diterima. Batas kedatangan ${formatTanggalJam(hasil.batas_kedatangan)} WIB.`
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
      <header>
        <h1 className="font-heading text-2xl font-bold tracking-tight text-[#101828]">
          Pengajuan Gadai
        </h1>
        <p className="text-sm text-[#667085]">Review pengajuan dari anggota: terima atau tolak</p>
      </header>

      {pesan && <Alert variant="success">{pesan}</Alert>}

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <div className={cn('min-w-0 flex-1 space-y-4', kode && 'hidden lg:block')}>
          <div role="tablist" className="flex gap-1 overflow-x-auto rounded-full bg-white p-1">
            {TAB.map(([nilai, label]) => (
              <button
                key={nilai}
                role="tab"
                aria-selected={status === nilai}
                onClick={() => {
                  setDaftar(null);
                  setParams(nilai === 'diajukan' ? {} : { status: nilai });
                }}
                className={cn(
                  'min-h-11 shrink-0 rounded-full px-3.5 text-xs font-semibold',
                  status === nilai ? warna.gelap : 'text-[#667085]',
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {galatDaftar && <Alert variant="error">{galatDaftar}</Alert>}
          {!daftar && !galatDaftar && muat}
          {daftar?.length === 0 && (
            <p className={cn(kartu, 'text-center text-sm text-[#667085]')}>Tidak ada pengajuan.</p>
          )}
          <ul className="space-y-2.5">
            {daftar?.map((p) => (
              <li key={p.kode}>
                <Link
                  to={{ pathname: `/pengurus/pengajuan/${p.kode}`, search: params.toString() }}
                  onClick={bukaDetail}
                  className={cn(
                    kartu,
                    'flex min-h-11 items-center gap-3',
                    p.kode === kode && 'ring-2 ring-[#059638]',
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-[#101828]">{p.nama_barang}</p>
                    <p className="truncate text-xs text-[#667085]">
                      {p.kode} · {p.anggota?.nama_sesuai_ktp} · {formatTanggalJam(p.diajukan_pada)}
                    </p>
                  </div>
                  <span className="text-sm font-semibold whitespace-nowrap">
                    {formatRupiah(p.pinjaman_diminta)}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-[#667085]" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </div>

        {kode && (
          <section className={cn(kartu, 'w-full space-y-4 lg:w-105 lg:shrink-0')}>
            <Link
              to={{ pathname: '/pengurus/pengajuan', search: params.toString() }}
              className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[#667085] lg:hidden"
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
                    Batas kedatangan: {formatTanggalJam(detail.batas_kedatangan)} WIB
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
                          onClick={() => review({ keputusan: 'tolak', alasan: alasan.trim() })}
                          disabled={!alasanValid || proses}
                          className={cn(pill, warna.danger, 'px-3')}
                        >
                          {proses && <Loader2 className="size-4 animate-spin" aria-hidden />}
                          Tolak Pengajuan
                        </button>
                      ) : (
                        <button
                          onClick={() => review({ keputusan: 'terima' })}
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
                        Terima = anggota diminta membawa barang ke kantor paling lambat 7 hari.
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
