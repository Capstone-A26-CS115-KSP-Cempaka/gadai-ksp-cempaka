import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, CircleAlert, Clock, Eye, Loader2, X } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Ringkasan } from '@/features/anggota/Alur';
import { STATUS } from '@/features/anggota/pengajuan/status';
import { formatRupiah, formatTanggal, formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import { KepalaAlur, KepalaKonfirmasi, PilihKeputusan, SetelahIni, TombolLanjut } from '../alur';
import { kartu, pill, warna } from '../verifikasi/gaya';
import { BerkasBaris, KepalaAnggota } from './bagian';
import { PeninjauanBarang } from './PanelPeninjauan';
import { jt, teksBarang } from './teks';

const HARI = 86_400_000;
const LANGKAH = ['Data barang', 'Pemeriksaan', 'Keputusan', 'Konfirmasi'];
const lapisKartu = 'mx-auto w-full max-w-155 space-y-4 rounded-3xl bg-white p-5 sm:p-6';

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

/** Langkah 1 (S-08) dan tampilan baca untuk status lain. */
function DataBarang({ p }) {
  const [kini] = useState(Date.now); // waktu dibuka; cukup untuk hitungan sisa hari
  const sisaHari =
    p.status === 'diterima' && Math.ceil((new Date(p.batas_kedatangan) - kini) / HARI);
  const acuan = `${formatRupiah(p.nilai_acuan)}${p.satuan && p.satuan !== 'unit' ? `/${p.satuan}` : ''}`;
  return (
    <>
      <KepalaAnggota
        p={p}
        judul={p.anggota?.nama_sesuai_ktp}
        sub={`${p.anggota?.kode_anggota}, akun ${p.anggota?.status_akun ?? '-'}`}
        kanan={<Lencana status={p.status} />}
      />
      <BerkasBaris p={p} />
      <dl className="space-y-2.5 rounded-2xl bg-[#f5f7f6] p-4 text-sm">
        {[
          ['Jenis barang', `${p.jenis} (${p.persen}%)`],
          ['Merek, barang', teksBarang(p)],
          ['Deskripsi', p.deskripsi],
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4">
            <dt className="shrink-0 text-[#667085]">{k}</dt>
            <dd className="min-w-0 text-right wrap-break-word text-[#101828]">{v}</dd>
          </div>
        ))}
        <hr className="border-[#e4e7ec]" />
        {[
          ['Pinjaman diminta', formatRupiah(p.pinjaman_diminta)],
          ['Harga acuan saat diajukan', acuan],
          p.estimasi_taksiran != null && [
            'Estimasi taksiran (perkiraan)',
            formatRupiah(p.estimasi_taksiran),
            'text-[#0b5d2a]',
          ],
          p.diterima_pada && ['Diterima', formatTanggal(p.diterima_pada)],
          p.batas_kedatangan && ['Batas datang', formatTanggalJam(p.batas_kedatangan)],
        ]
          .filter(Boolean)
          .map(([k, v, kelas]) => (
            <div key={k} className="flex justify-between gap-4">
              <dt className="shrink-0 text-[#667085]">{k}</dt>
              <dd className={cn('text-right font-semibold text-[#101828]', kelas)}>{v}</dd>
            </div>
          ))}
        {p.sumber_acuan && p.sumber_acuan !== 'tepat' && (
          <p className="flex flex-wrap items-center justify-end gap-1.5 text-xs text-[#667085]">
            <span className="rounded-full bg-[#fef4e2] px-2 py-0.5 font-semibold text-[#b54708]">
              Perlu dicek
            </span>
            {p.sumber_acuan === 'merek'
              ? 'Memakai nilai acuan merek'
              : 'Dari tahun terdekat yang terdaftar, bukan tahun barang'}
          </p>
        )}
      </dl>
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
    </>
  );
}

/** Langkah 2 (S-09): syarat dasar dari data back-end. */
function PemeriksaanOtomatis({ p }) {
  const c = p.pemeriksaan;
  const aktifAkun = p.anggota?.status_akun === 'aktif';
  const dalamRentang =
    p.pinjaman_diminta >= p.pinjaman_min && p.pinjaman_diminta <= p.pinjaman_maks;
  const berjalan = c ? c.pengajuan_aktif + (c.gadai_aktif ?? 0) : 0;
  const butir = [
    [
      aktifAkun,
      `Akun anggota berstatus ${aktifAkun ? 'Aktif' : (p.anggota?.status_akun ?? '-')}`,
      `${p.anggota?.kode_anggota}, akun ${p.anggota?.status_akun ?? '-'}`,
    ],
    c && [
      berjalan <= c.maks_pengajuan_aktif,
      `Pengajuan aktif ${berjalan} dari maks. ${c.maks_pengajuan_aktif}`,
      `Maksimal ${c.maks_pengajuan_aktif} gadai aktif dan pengajuan berjalan per anggota`,
    ],
    [
      dalamRentang,
      dalamRentang ? 'Nominal sesuai rentang pinjaman' : 'Nominal di luar rentang pinjaman',
      `${jt(p.pinjaman_min)} – ${jt(p.pinjaman_maks)}, diminta ${jt(p.pinjaman_diminta)}`,
    ],
    [null, 'Pinjaman final saat peninjauan', 'Estimasi hanya perkiraan, bukan janji pinjaman'],
  ].filter(Boolean);
  return (
    <ul className="space-y-2.5">
      {butir.map(([ok, judul, sub]) => (
        <li key={judul} className="flex items-center gap-3 rounded-2xl bg-[#f5f7f6] px-3.5 py-3">
          <span
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-full',
              ok ? 'bg-[#e7f6ec] text-[#059638]' : 'bg-[#fef4e2] text-[#b45309]',
              ok === false && 'bg-[#fdecec] text-[#dc2626]',
            )}
          >
            {ok ? (
              <Check className="size-4" aria-hidden />
            ) : (
              <CircleAlert className="size-4" aria-hidden />
            )}
          </span>
          <span className="min-w-0">
            <span className="block text-sm font-semibold text-[#101828]">{judul}</span>
            <span className="block text-xs text-[#667085]">{sub}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Review pengajuan Diajukan: Data barang → Pemeriksaan → Keputusan → Konfirmasi (S-08..S-10d). */
function ReviewPengajuan({ p, kembali, onReview }) {
  const [langkah, setLangkah] = useState(1); // 3.5 = layar alasan tolak (S-10b)
  const [keputusan, setKeputusan] = useState(null);
  const [alasan, setAlasan] = useState('');
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const tolak = keputusan === 'tolak';
  const alasanBersih = alasan.trim();
  const hari = p.pemeriksaan?.batas_kedatangan_hari ?? 7;
  const aktif = Math.min(Math.floor(langkah), 4);

  // Batas datang untuk ringkasan: hari ini + batas hari, pukul 23.59 WIB (angka final dari back-end).
  const [batas] = useState(() => {
    const d = new Date(Date.now() + hari * HARI);
    return `${formatTanggal(d)}, 23.59 WIB`;
  });

  async function kirim() {
    setProses(true);
    setGalat('');
    try {
      await onReview(tolak ? { aksi: 'tolak', alasan: alasanBersih } : { aksi: 'terima' });
    } catch (e) {
      setGalat(e.details?.[0]?.message ?? e.message);
      setProses(false);
    }
  }

  const mundur = { 2: 1, 3: 2, 3.5: 3, 4: tolak ? 3.5 : 3 }[langkah];
  const kepala = (
    <KepalaAlur
      label={langkah === 1 ? 'Daftar pengajuan' : 'Kembali'}
      ke={langkah === 1 ? kembali : undefined}
      onKembali={() => setLangkah(mundur)}
      langkah={LANGKAH}
      aktif={aktif}
    />
  );
  const tombolKembali = (label = 'Kembali') => (
    <button
      type="button"
      onClick={() => setLangkah(mundur)}
      className={cn(pill, warna.soft, 'max-sm:hidden')}
    >
      {label}
    </button>
  );

  if (langkah === 1)
    return (
      <div className="space-y-4">
        {kepala}
        <section className={lapisKartu}>
          <DataBarang p={p} />
          <div className="flex justify-end">
            <TombolLanjut onClick={() => setLangkah(2)}>Lanjut ke pemeriksaan</TombolLanjut>
          </div>
        </section>
      </div>
    );

  if (langkah === 2)
    return (
      <div className="space-y-4">
        {kepala}
        <section className={lapisKartu}>
          <div>
            <h2 className="font-heading text-xl font-bold text-[#101828]">Pemeriksaan otomatis</h2>
            <p className="mt-1 text-sm text-[#667085]">
              Sistem sudah mengecek syarat dasar. Semua hijau berarti aman diterima.
            </p>
          </div>
          <PemeriksaanOtomatis p={p} />
          <div className="flex justify-end gap-2.5">
            {tombolKembali()}
            <TombolLanjut onClick={() => setLangkah(3)}>Lanjut ke keputusan</TombolLanjut>
          </div>
        </section>
      </div>
    );

  if (langkah === 3)
    return (
      <div className="space-y-4">
        {kepala}
        <section className={lapisKartu}>
          <h2 className="font-heading text-xl font-bold text-[#101828]">Terima pengajuan ini?</h2>
          <PilihKeputusan
            nilai={keputusan}
            onPilih={setKeputusan}
            terima={['Terima', 'Anggota diminta datang membawa barang.']}
            tolak={['Tolak', 'Tulis alasan untuk anggota.']}
          />
          <p className="flex items-start gap-2.5 rounded-xl bg-[#e8f0fe] px-3.5 py-3 text-sm text-[#101828]">
            <Clock className="mt-0.5 size-4 shrink-0 text-[#2563eb]" aria-hidden />
            Jika diterima, anggota perlu datang membawa barang dan dokumen asli paling lambat {
              hari
            }{' '}
            hari lagi, pukul 23.59 WIB. Setelah itu pengajuan otomatis kedaluwarsa.
          </p>
          <div className="flex justify-end gap-2.5">
            {tombolKembali()}
            <TombolLanjut disabled={!keputusan} onClick={() => setLangkah(tolak ? 3.5 : 4)} />
          </div>
        </section>
      </div>
    );

  if (langkah === 3.5)
    return (
      <div className="space-y-4">
        {kepala}
        <section className={lapisKartu}>
          <label htmlFor="alasan-review" className="block">
            <span className="font-heading text-xl font-bold text-[#101828]">
              Alasan penolakan untuk anggota (wajib)
            </span>
          </label>
          <div className="space-y-1.5">
            <textarea
              id="alasan-review"
              rows={4}
              maxLength={200}
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              placeholder="Contoh: Foto barang buram, mohon ajukan ulang dengan foto yang jelas."
              className="w-full rounded-xl border-[1.5px] border-[#e4e7ec] px-3.5 py-3 text-base outline-none focus:border-[#059638] sm:text-sm"
            />
            <p className="text-xs text-[#667085]">Tulis alasan minimal 5 karakter.</p>
          </div>
          <div className="flex justify-end gap-2.5">
            {tombolKembali('Batal')}
            <TombolLanjut disabled={alasanBersih.length < 5} onClick={() => setLangkah(4)} />
          </div>
        </section>
      </div>
    );

  const anggota = `${p.anggota?.nama_sesuai_ktp}, ${p.anggota?.kode_anggota}`;
  const baris = tolak
    ? [
        ['Nomor pengajuan', p.kode],
        ['Anggota', anggota],
        ['Keputusan', 'Tolak', 'font-semibold text-[#dc2626]'],
        ['Alasan', alasanBersih],
      ]
    : [
        ['Nomor pengajuan', p.kode],
        ['Anggota', anggota],
        ['Barang', `${p.jenis}, ${teksBarang(p)}`],
        ['Pinjaman diminta', formatRupiah(p.pinjaman_diminta), 'font-semibold'],
        ['Rentang pinjaman', `${jt(p.pinjaman_min)} – ${jt(p.pinjaman_maks)}`],
        ['Keputusan', 'Terima', 'font-semibold text-[#059638]'],
      ];
  return (
    <div className="space-y-4">
      {kepala}
      <section className={lapisKartu}>
        <KepalaKonfirmasi
          Ikon={tolak ? X : Eye}
          bahaya={tolak}
          judul={`${tolak ? 'Tolak' : 'Terima'} pengajuan ${p.kode}?`}
          sub={
            tolak
              ? 'Cek sekali lagi. Alasan ini akan dilihat anggota.'
              : 'Cek sekali lagi. Anggota akan diminta datang membawa barang.'
          }
        />
        <Ringkasan baris={baris} />
        <SetelahIni
          bahaya={tolak}
          butir={
            tolak
              ? [
                  'Anggota mendapat notifikasi berisi alasan penolakan',
                  'Anggota bisa mengajukan ulang',
                ]
              : [
                  'Anggota mendapat notifikasi pengajuan diterima',
                  `Batas datang ke kantor: ${batas}`,
                  'Pinjaman final ditentukan saat peninjauan barang',
                ]
          }
        />
        {galat && <Alert variant="error">{galat}</Alert>}
        <div className="flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-between">
          <button
            type="button"
            onClick={() => setLangkah(1)}
            disabled={proses}
            className={cn(pill, warna.soft)}
          >
            Kembali periksa
          </button>
          <button
            type="button"
            onClick={kirim}
            disabled={proses}
            className={cn(pill, tolak ? warna.danger : warna.lime)}
          >
            {proses ? (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            ) : tolak ? (
              <X className="size-4" aria-hidden />
            ) : (
              <Check className="size-4" aria-hidden />
            )}
            {tolak ? 'Tolak pengajuan' : 'Terima pengajuan'}
          </button>
        </div>
      </section>
    </div>
  );
}

/**
 * Detail satu pengajuan untuk pengurus.
 * Diajukan → Review (Figma S-08..S-10d); Diterima → Peninjauan Barang (S-11..S-15);
 * status lain → data saja.
 * @param {{ p: object, kembali: object|string, onReview: (body: object) => Promise<void>,
 *   onPeninjauanSelesai: (hasil: object) => void }} props
 */
export function DetailPengajuan({ p, kembali, onReview, onPeninjauanSelesai }) {
  if (p.status === 'diajukan')
    return <ReviewPengajuan p={p} kembali={kembali} onReview={onReview} />;
  if (p.status === 'diterima')
    return (
      <PeninjauanBarang key={p.kode} p={p} kembali={kembali} onSelesai={onPeninjauanSelesai} />
    );
  return (
    <div className="space-y-4">
      <KepalaAlur label="Daftar pengajuan" ke={kembali} />
      <section className={cn(kartu, 'mx-auto w-full max-w-155 space-y-4 sm:p-6')}>
        <DataBarang p={p} />
      </section>
    </div>
  );
}
