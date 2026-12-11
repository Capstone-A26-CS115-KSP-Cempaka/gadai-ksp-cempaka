import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ChevronLeft, CircleAlert, Clock, Loader2 } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { BerkasBarang } from '@/features/anggota/pengajuan/BerkasBarang';
import { STATUS } from '@/features/anggota/pengajuan/status';
import { formatRupiah, formatTanggal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { kartu, pill, warna } from '../verifikasi/gaya';
import { PanelPeninjauan } from './PanelPeninjauan';

const HARI = 86_400_000;
const ringkas = new Intl.NumberFormat('id-ID', { notation: 'compact', maximumFractionDigits: 2 });
const jt = (n) => `Rp${ringkas.format(n)}`;
const inisial = (nama = '') =>
  nama
    .split(/\s+/)
    .map((k) => k[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

/** Baris label kiri, nilai kanan (Figma: Body/Regular muted + Body/Default). */
const Baris = ({ label, children, tebal }) => (
  <div className="flex items-start gap-2 text-sm">
    <dt className="flex-1 text-[#667085]">{label}</dt>
    <dd
      className={cn(
        'max-w-[65%] text-right wrap-break-word text-[#101828]',
        tebal ? 'font-semibold' : 'font-medium',
      )}
    >
      {children}
    </dd>
  </div>
);

const Lencana = ({ status }) => (
  <span
    className={cn(
      'inline-flex shrink-0 items-center gap-1.5 rounded-full py-1 pr-3 pl-2.5 text-xs font-semibold',
      STATUS[status]?.kelas,
    )}
  >
    <span className="size-1.5 rounded-full bg-current" aria-hidden />
    {STATUS[status]?.label ?? status}
  </span>
);

/** Stepper Figma 16/05: Review → Peninjauan barang → Simpan. */
function Stepper({ p, kembali }) {
  const tahap = { diajukan: 0, diterima: 1, selesai: 3 }[p.status];
  const langkah = [
    ['Review', p.diterima_pada ? `Diterima ${formatTanggal(p.diterima_pada)}` : 'Terima / tolak'],
    [
      'Peninjauan barang',
      p.batas_kedatangan
        ? `Batas datang ${formatTanggal(p.batas_kedatangan)}`
        : 'Saat anggota datang',
    ],
    ['Simpan', p.transaksi ? `Menjadi ${p.transaksi.kode}` : 'Gadai Aktif · dana diserahkan'],
  ];
  return (
    <nav
      aria-label="Tahap pengajuan"
      className="flex flex-col gap-2 rounded-3xl bg-white p-2 md:flex-row md:items-center md:rounded-full"
    >
      <Link
        to={kembali}
        className="inline-flex min-h-11 shrink-0 items-center gap-1.5 self-start rounded-full bg-[#f5f7f6] px-3.5 text-xs font-semibold text-[#101828] md:self-auto"
      >
        <ChevronLeft className="size-4" aria-hidden /> Kembali
      </Link>
      {tahap != null &&
        langkah.map(([judul, sub], i) => {
          const selesai = i < tahap;
          const aktif = i === tahap;
          return (
            <div
              key={judul}
              aria-current={aktif ? 'step' : undefined}
              className={cn(
                'flex min-w-0 flex-1 items-center gap-2.5 rounded-full px-2.5 py-1.5',
                aktif && 'bg-[#e7f6ec]',
              )}
            >
              <span
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                  selesai && 'bg-[#059638] text-white',
                  aktif && 'bg-[#0e2a1a] text-[#99ff00]',
                  !selesai && !aktif && 'bg-[#f5f7f6] text-[#667085]',
                )}
              >
                {selesai ? <Check className="size-4" aria-hidden /> : i + 1}
              </span>
              <span className={cn('min-w-0', !selesai && !aktif && 'text-[#667085]')}>
                <span className="block truncate text-sm font-semibold">{judul}</span>
                <span className="block truncate text-xs font-medium text-[#667085]">{sub}</span>
              </span>
            </div>
          );
        })}
    </nav>
  );
}

/** Kartu "Data pengajuan" (kiri). */
function DataPengajuan({ p, review }) {
  const [kini] = useState(Date.now); // waktu dibuka; cukup untuk hitungan sisa hari
  const sisaHari =
    p.status === 'diterima' && Math.ceil((new Date(p.batas_kedatangan) - kini) / HARI);
  const barang = [p.nama_barang, p.tahun_barang, `${p.jumlah} ${p.satuan ?? 'unit'}`]
    .filter(Boolean)
    .join(' · ');
  return (
    <section className={cn(kartu, 'h-full space-y-3')} aria-label="Data pengajuan">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 font-heading text-base font-bold text-[#101828]">Data pengajuan</h2>
        <Lencana status={p.status} />
      </div>
      <div className="flex items-center gap-3 rounded-2xl bg-[#f5f7f6] p-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#e7f6ec] text-sm font-semibold text-[#0b5d2a]">
          {inisial(p.anggota?.nama_sesuai_ktp)}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold text-[#101828]">
            {p.anggota?.nama_sesuai_ktp}
          </span>
          <span className="block truncate text-xs font-medium text-[#667085]">
            {p.anggota?.kode_anggota} · akun {p.anggota?.status_akun ?? '-'}
          </span>
        </span>
      </div>

      {p.berkas && (
        // Figma: satu baris kotak kecil (Foto 1–3 + dokumen). BerkasBarang milik modul anggota
        // tidak diubah; ukurannya diatur dari sini menjadi grid 4 kolom persegi.
        <div className="[&>div:first-child]:mt-0 [&>div:first-child]:grid [&>div:first-child]:grid-cols-4 [&>div:first-child>*]:aspect-square [&>div:first-child>*]:h-auto! [&>div:first-child>*]:w-full!">
          <BerkasBarang kode={p.kode} foto={p.berkas.foto} dokumen={p.berkas.dokumen} />
        </div>
      )}

      <dl className={cn('grid gap-x-6 gap-y-2', review && 'xl:grid-cols-2')}>
        <div className="space-y-2">
          <Baris label="Jenis barang">
            {p.jenis} ({p.persen}%)
          </Baris>
          <Baris label="Merek · barang">{barang}</Baris>
          <Baris label="Deskripsi">{p.deskripsi}</Baris>
        </div>
        <div className="space-y-2">
          <Baris label="Pinjaman diminta" tebal>
            {formatRupiah(p.pinjaman_diminta)}
          </Baris>
          <Baris label="Harga acuan saat diajukan" tebal>
            {formatRupiah(p.nilai_acuan)}
            {p.satuan && p.satuan !== 'unit' ? `/${p.satuan}` : ''}
            {p.sumber_acuan && p.sumber_acuan !== 'tepat' && (
              <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-normal text-[#667085]">
                <span className="rounded-full bg-[#fef4e2] px-2 py-0.5 font-semibold text-[#b54708]">
                  Perlu dicek
                </span>
                {p.sumber_acuan === 'merek'
                  ? 'Memakai nilai acuan merek'
                  : 'Dari tahun terdekat yang terdaftar, bukan tahun barang'}
              </span>
            )}
          </Baris>
          {!review && p.estimasi_taksiran != null && (
            <Baris label="Estimasi taksiran" tebal>
              <span className="text-[#0b5d2a]">{formatRupiah(p.estimasi_taksiran)}</span>
            </Baris>
          )}
          {p.diterima_pada && (
            <Baris label="Diterima">
              {formatTanggal(p.diterima_pada)}
              {p.batas_kedatangan && ` · batas datang ${formatTanggal(p.batas_kedatangan)}`}
            </Baris>
          )}
        </div>
      </dl>

      {review && p.estimasi_taksiran != null && (
        <>
          <hr className="border-[#e4e7ec]" />
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#059638] bg-[#f2ffe0] px-3.5 py-3">
            <div className="flex-1">
              <p className="text-xs font-medium text-[#667085]">Estimasi taksiran (perkiraan)</p>
              <p className="font-heading text-xl font-bold tracking-[-0.2px] text-[#101828]">
                {formatRupiah(p.estimasi_taksiran)}
              </p>
            </div>
            <p className="text-xs font-medium text-[#0b5d2a]">
              min {formatRupiah(p.pinjaman_min)} – maks {formatRupiah(p.pinjaman_maks)} ({p.persen}
              %)
            </p>
          </div>
        </>
      )}

      {sisaHari !== false && (
        <p className="flex items-center gap-2 rounded-xl bg-[#fef4e2] px-3 py-2.5 text-xs font-medium text-[#101828]">
          <Clock className="size-4 shrink-0 text-[#b45309]" aria-hidden />
          {sisaHari > 0 ? `Batas kedatangan ${sisaHari} hari lagi` : 'Batas kedatangan hari ini'}
        </p>
      )}
      {p.alasan_tolak && <Alert variant="error">Alasan ditolak: {p.alasan_tolak}</Alert>}
      {p.transaksi && (
        <Link
          to={`/pengurus/pembayaran/${p.transaksi.kode}`}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-[#0b5d2a]"
        >
          Buka transaksi {p.transaksi.kode}
        </Link>
      )}
    </section>
  );
}

/** "Pemeriksaan otomatis" (Figma 16): ringkasan syarat dari data back-end. */
function PemeriksaanOtomatis({ p }) {
  const c = p.pemeriksaan;
  const dalamRentang =
    p.pinjaman_diminta >= p.pinjaman_min && p.pinjaman_diminta <= p.pinjaman_maks;
  const butir = [
    [
      p.anggota?.status_akun === 'aktif',
      `Akun anggota berstatus ${p.anggota?.status_akun === 'aktif' ? 'Aktif' : (p.anggota?.status_akun ?? '-')}`,
      `${p.anggota?.kode_anggota} · akun ${p.anggota?.status_akun ?? '-'}`,
    ],
    c && [
      c.pengajuan_aktif + (c.gadai_aktif ?? 0) <= c.maks_pengajuan_aktif,
      `Pengajuan berjalan ${c.pengajuan_aktif} + gadai aktif ${c.gadai_aktif ?? 0} dari maks. ${c.maks_pengajuan_aktif}`,
      `Maksimal ${c.maks_pengajuan_aktif} gadai aktif dan pengajuan berjalan per anggota`,
    ],
    [
      dalamRentang,
      dalamRentang ? 'Nominal sesuai rentang pinjaman' : 'Nominal di luar rentang pinjaman',
      `${jt(p.pinjaman_min)} – ${jt(p.pinjaman_maks)} · diminta ${jt(p.pinjaman_diminta)}`,
    ],
    [false, 'Pinjaman final saat peninjauan', 'Estimasi hanya perkiraan, bukan janji pinjaman'],
  ].filter(Boolean);
  return (
    <section className={cn(kartu, 'space-y-2.5')} aria-label="Pemeriksaan otomatis">
      <h2 className="font-heading text-base font-bold text-[#101828]">Pemeriksaan otomatis</h2>
      <ul className="space-y-2.5">
        {butir.map(([ok, judul, sub]) => (
          <li key={judul} className="flex items-start gap-2.5">
            <span
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-full',
                ok ? 'bg-[#e7f6ec] text-[#059638]' : 'bg-[#fef4e2] text-[#b45309]',
              )}
            >
              {ok ? (
                <Check className="size-3.5" aria-hidden />
              ) : (
                <CircleAlert className="size-3.5" aria-hidden />
              )}
            </span>
            <span className="min-w-0 text-xs">
              <span className="block font-semibold text-[#101828]">{judul}</span>
              <span className="block font-medium text-[#667085]">{sub}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** "Keputusan" (Figma 16): Terima → anggota diminta datang; Tolak wajib alasan. */
function Keputusan({ p, onReview }) {
  const [tolak, setTolak] = useState(false);
  const [alasan, setAlasan] = useState('');
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const alasanValid = alasan.trim().length >= 5;
  const hari = p.pemeriksaan?.batas_kedatangan_hari;

  async function kirim(body) {
    setProses(true);
    setGalat('');
    try {
      await onReview(body);
    } catch (e) {
      setGalat(e.details?.[0]?.message ?? e.message);
      setProses(false);
    }
  }

  return (
    <section className={cn(kartu, 'flex flex-1 flex-col gap-3')} aria-label="Keputusan">
      <h2 className="font-heading text-base font-bold text-[#101828]">Keputusan</h2>
      {tolak ? (
        <div className="space-y-1.5">
          <label htmlFor="alasan" className="block text-xs font-semibold text-[#101828]">
            Alasan penolakan untuk anggota (wajib)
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
        </div>
      ) : (
        <p className="flex items-start gap-2.5 rounded-xl bg-[#e8f0fe] px-3 py-2.5 text-xs font-medium text-[#101828]">
          <Clock className="mt-px size-4 shrink-0 text-[#2563eb]" aria-hidden />
          Jika diterima, anggota perlu datang membawa barang dan dokumen asli
          {hari ? ` paling lambat ${hari} hari lagi, pukul 23.59 WIB` : ' sebelum batas kedatangan'}
          . Setelah itu pengajuan otomatis kedaluwarsa.
        </p>
      )}
      <div className="flex-1" />
      {galat && <Alert variant="error">{galat}</Alert>}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => setTolak(!tolak)}
          disabled={proses}
          className={cn(pill, tolak ? warna.soft : warna.danger)}
        >
          {tolak ? 'Batal' : 'Tolak'}
        </button>
        {tolak ? (
          <button
            type="button"
            onClick={() => kirim({ aksi: 'tolak', alasan: alasan.trim() })}
            disabled={!alasanValid || proses}
            className={cn(pill, warna.danger, 'px-3')}
          >
            {proses && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Tolak Pengajuan
          </button>
        ) : (
          <button
            type="button"
            onClick={() => kirim({ aksi: 'terima' })}
            disabled={proses}
            className={cn(pill, warna.lime, 'px-3')}
          >
            {proses && <Loader2 className="size-4 animate-spin" aria-hidden />}
            Terima Pengajuan
          </button>
        )}
      </div>
    </section>
  );
}

/**
 * Detail satu pengajuan untuk pengurus.
 * Diajukan → Figma "16 Review Pengajuan"; Diterima → Figma "05 Peninjauan Barang";
 * status lain → data saja.
 * @param {{ p: object, kembali: object|string, onReview: (body: object) => Promise<void>,
 *   onPeninjauanSelesai: (hasil: object) => void }} props
 */
export function DetailPengajuan({ p, kembali, onReview, onPeninjauanSelesai }) {
  return (
    <div className="space-y-4">
      <Stepper p={p} kembali={kembali} />
      {p.status === 'diajukan' ? (
        <div className="flex flex-col gap-4 xl:flex-row xl:items-stretch">
          <div className="min-w-0 flex-1">
            <DataPengajuan p={p} review />
          </div>
          <div className="flex flex-col gap-4 xl:w-95 xl:shrink-0">
            <PemeriksaanOtomatis p={p} />
            <Keputusan p={p} onReview={onReview} />
          </div>
        </div>
      ) : p.status === 'diterima' ? (
        <div className="flex flex-col gap-4 xl:flex-row xl:items-stretch">
          <div className="xl:w-100 xl:shrink-0">
            <DataPengajuan p={p} />
          </div>
          <section className={cn(kartu, 'min-w-0 flex-1')} aria-label="Peninjauan barang">
            <PanelPeninjauan key={p.kode} pengajuan={p} onSelesai={onPeninjauanSelesai} />
          </section>
        </div>
      ) : (
        <div className="max-w-2xl">
          <DataPengajuan p={p} />
        </div>
      )}
    </div>
  );
}
