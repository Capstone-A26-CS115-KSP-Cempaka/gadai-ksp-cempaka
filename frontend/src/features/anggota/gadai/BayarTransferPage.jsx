import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Copy,
  Image as IkonGambar,
  Landmark,
  Plus,
  Send,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import {
  ambilBuktiSaya,
  ambilDetailGadai,
  ambilRekening,
  ambilTagihan,
  kirimBukti,
} from '@/api/gadai';
import { formatRupiah, formatTanggal, formatTanggalJam, hariIniWib } from '@/lib/format';
import { siapkanBerkas } from '@/lib/foto';
import { JAM_KANTOR } from '@/lib/kantor';
import { cn } from '@/lib/utils';
import {
  KepalaKonfirmasi,
  Nota,
  Ringkasan,
  SetelahIni,
  Stepper,
  StripLangkah,
  kelasAbu,
  kelasUtama,
} from '../Alur';
import { GambarBerkas } from '../Gambar';
import { Spot } from '../Ilustrasi';
import { useJudul } from '../useJudul';
import { lencanaGadai, rincianTebus, teksBulan } from './status';

/**
 * Bayar & Tebus anggota 4 langkah: pilih bunga/tebus, transfer, unggah bukti, konfirmasi
 * (FR-47, FR-49, BR-22 – BR-27).
 * Modul: anggota, penanggung jawab: Hafizh.
 * Nominal selalu dari back-end (GET /tagihan) untuk tanggal transfer yang dipilih dan dikirim apa adanya;
 * back-end menolak nominal yang tidak sama dengan tagihan, jadi nominal tidak bisa diubah anggota.
 * Bayar bunga = 1 bulan per bukti; bulan berikutnya dikirim setelah bukti ini diperiksa (BR-24).
 */

const LANGKAH = ['Pilih', 'Transfer', 'Unggah bukti', 'Konfirmasi'];
const TIPE_GAMBAR = ['image/jpeg', 'image/png', 'application/pdf'];

/** Tanggal YYYY-MM-DD digeser n hari. */
const geserHari = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Bukti terakhir ditolak dan belum ada pembayaran sesudahnya: anggota perlu kirim ulang. */
function perluKirimUlang(bukti, riwayat) {
  const b = bukti[0];
  if (b?.status !== 'ditolak') return false;
  return !riwayat.some(
    (p) => p.status === 'valid' && new Date(p.tanggal_bayar) > new Date(b.diverifikasi_pada),
  );
}

const teksDibayar = (x) => (x.jenis === 'tebus' ? 'Tebus barang' : `Bunga bulan ${teksBulan(x)}`);

function TombolSalin({ teks, label, className }) {
  const [tersalin, setTersalin] = useState(false);
  const salin = async () => {
    try {
      await navigator.clipboard.writeText(teks);
      setTersalin(true);
      setTimeout(() => setTersalin(false), 2000);
    } catch {
      setTersalin(false); // teks tetap terlihat dan bisa disalin manual
    }
  };
  return (
    <button
      type="button"
      onClick={salin}
      aria-label={label}
      className={cn(
        'inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-4 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        className,
      )}
    >
      {tersalin ? (
        <Check className="size-3.5" aria-hidden />
      ) : (
        <Copy className="size-3.5" aria-hidden />
      )}
      {tersalin ? 'Tersalin' : 'Salin'}
    </button>
  );
}

/** Kartu putih di tengah. */
function Kartu({ children, lebar }) {
  return (
    <div
      className={cn(
        'mx-auto w-full space-y-5 rounded-3xl bg-background p-5 max-sm:px-4 sm:p-6',
        lebar ? 'max-w-none' : 'max-w-140',
      )}
    >
      {children}
    </div>
  );
}

const Judul = ({ children }) => (
  <h2 className="text-xl font-bold max-sm:text-lg max-sm:leading-6">{children}</h2>
);

function Tombol({ onKembali, labelKembali = 'Kembali', children }) {
  return (
    <div className="flex flex-wrap justify-end gap-3 max-sm:flex-col">
      {onKembali && (
        <button type="button" onClick={onKembali} className={cn(kelasAbu, 'max-sm:hidden')}>
          {labelKembali}
        </button>
      )}
      {children}
    </div>
  );
}

function Pilihan({ spot, judul, nominal, sub, aktif, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={aktif}
      className={cn(
        'flex flex-col items-start gap-2 rounded-2xl border p-4 text-left sm:p-5',
        aktif ? 'border-2 border-success bg-[#e7f6ec]' : 'border-border hover:bg-muted',
      )}
    >
      <Spot nama={spot} />
      <span className="mt-1 text-sm font-semibold">{judul}</span>
      <span className="font-heading text-xl font-bold">{nominal}</span>
      <span className="text-xs text-muted-foreground">{sub}</span>
    </button>
  );
}

function LangkahPilih({ g, tagihan, galatTagihan, jenis, onJenis, onLanjut }) {
  const lencana = lencanaGadai(g, g.ambang_hari);
  const tempo =
    lencana.label === 'Lancar' ? `Jatuh tempo ${formatTanggal(g.jatuh_tempo)}` : lencana.label;
  const { bunga, tebus } = tagihan ?? {};
  return (
    <Kartu lebar>
      <Judul>Mau bayar apa?</Judul>
      {galatTagihan && !tagihan ? (
        <Alert variant="error">{galatTagihan}</Alert>
      ) : !tagihan ? (
        <p className="text-sm text-muted-foreground">Menghitung tagihan…</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <Pilihan
            spot="spot-dompet"
            judul="Bayar bunga"
            nominal={formatRupiah(bunga.nominal)}
            sub={`Bulan ${teksBulan(bunga)}, jatuh tempo maju ke ${formatTanggal(bunga.jatuh_tempo_baru)}`}
            aktif={jenis === 'bunga'}
            onClick={() => onJenis('bunga')}
          />
          <Pilihan
            spot="spot-perhiasan"
            judul="Tebus barang"
            nominal={formatRupiah(tebus.nominal)}
            sub="Gadai selesai, barang diambil di kantor"
            aktif={jenis === 'tebus'}
            onClick={() => onJenis('tebus')}
          />
        </div>
      )}
      <p className="flex gap-2.5 rounded-2xl bg-[#fef4e2] px-4 py-3 text-sm">
        <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
        {tempo}, tanpa denda.
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">
          Mau bayar tunai? Datang ke kantor koperasi,{' '}
          {JAM_KANTOR.charAt(0).toLowerCase() + JAM_KANTOR.slice(1)}.
        </p>
        <button
          type="button"
          onClick={onLanjut}
          disabled={!jenis || !tagihan}
          className={kelasUtama}
        >
          Lanjut <ChevronRight className="size-4" aria-hidden />
        </button>
      </div>
    </Kartu>
  );
}

function LangkahTransfer({ g, t, rekening, rekId, onRekening, onKembali, onLanjut }) {
  return (
    <Kartu>
      <Judul>Transfer ke rekening koperasi</Judul>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-secondary p-5 text-white">
        <div>
          <p className="text-xs">Transfer tepat</p>
          <p className="font-heading text-2xl font-bold whitespace-nowrap text-primary sm:text-3xl">
            {formatRupiah(t.nominal)}
          </p>
          <p className="text-xs">
            {t.jenis === 'bunga'
              ? `Bunga bulan ${teksBulan(t)}, ${t.jumlah_bulan} bulan`
              : rincianTebus(g)}
          </p>
        </div>
        <TombolSalin
          teks={String(t.nominal)}
          label="Salin nominal transfer"
          className="bg-primary text-primary-foreground"
        />
      </div>
      <div>
        <p className="text-xs font-semibold">Rekening tujuan</p>
        <ul className="mt-2 space-y-2">
          {rekening.map((r) => (
            <li
              key={r.id}
              className={cn(
                'flex items-center gap-3 rounded-2xl border p-3',
                r.id === rekId ? 'border-success bg-[#e7f6ec]' : 'border-transparent bg-muted',
              )}
            >
              <button
                type="button"
                onClick={() => onRekening(r.id)}
                aria-pressed={r.id === rekId}
                className="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border bg-background">
                  <Landmark className="size-4.5 text-[#0b5d2a]" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold wrap-break-word">
                    {r.nama_bank} {r.nomor_rekening}
                  </span>
                  <span className="block text-xs wrap-break-word text-muted-foreground">
                    a.n. {r.atas_nama}
                  </span>
                </span>
              </button>
              <TombolSalin
                teks={r.nomor_rekening}
                label={`Salin nomor rekening ${r.nama_bank}`}
                className="bg-background"
              />
            </li>
          ))}
        </ul>
        {rekening.length > 1 && (
          <p className="mt-2 text-xs text-muted-foreground">
            Pilih rekening yang Anda pakai untuk transfer.
          </p>
        )}
      </div>
      <p className="flex gap-2.5 rounded-2xl bg-[#fef4e2] px-4 py-3 text-sm">
        <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
        Biaya admin bank ditanggung anggota. Nominal yang masuk harus sama dengan tagihan.
      </p>
      <Tombol onKembali={onKembali}>
        <button type="button" onClick={onLanjut} className={kelasUtama}>
          Saya sudah transfer <ChevronRight className="size-4" aria-hidden />
        </button>
      </Tombol>
    </Kartu>
  );
}

function ChipTanggal({ aktif, onClick, disabled, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={aktif}
      className={cn(
        'inline-flex min-h-11 items-center gap-1.5 rounded-full border px-4 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-50',
        aktif
          ? 'border-success bg-[#e7f6ec] font-semibold text-[#0b5d2a]'
          : 'border-border bg-background hover:bg-muted',
      )}
    >
      {children}
    </button>
  );
}

function LangkahUnggah({
  t,
  r,
  isian,
  setIsian,
  tanggal,
  mulai,
  onTanggal,
  galatTagihan,
  onKembali,
  onLanjut,
}) {
  const [galat, setGalat] = useState(null);
  const [catatanBuka, setCatatanBuka] = useState(!!(isian.no_referensi || isian.catatan));
  const hariIni = hariIniWib();
  const kemarin = geserHari(hariIni, -1);
  // Transfer tidak bisa sebelum tanggal gadai (back-end menolak): pilihannya tetap tampil tapi nonaktif.
  const bisaKemarin = kemarin >= mulai;
  const lainnya = tanggal !== hariIni && tanggal !== kemarin;
  const [pilihLain, setPilihLain] = useState(lainnya);
  const ubah = (k, v) => setIsian((s) => ({ ...s, [k]: v }));

  // Foto kamera > 2 MB dikecilkan dulu; PDF > 2 MB ditolak.
  const pilihGambar = async (berkas) => {
    if (!berkas) return;
    try {
      ubah('gambar', await siapkanBerkas(berkas, TIPE_GAMBAR));
      setGalat(null);
    } catch (err) {
      setGalat(err.message);
    }
  };
  const lanjut = () => {
    if (!isian.gambar) return setGalat('Unggah foto bukti transfer.');
    if (!isian.atas_nama_sendiri && !isian.nama_pengirim.trim()) {
      return setGalat('Isi nama pemilik rekening pengirim.');
    }
    setGalat(null);
    onLanjut();
  };
  const sinkron = t.tanggal === tanggal;

  return (
    <Kartu>
      <Judul>Unggah bukti transfer</Judul>
      <div
        className={cn(
          'flex flex-wrap items-center gap-3 rounded-2xl p-3',
          isian.gambar ? 'bg-muted' : 'border-2 border-dashed border-success/60 bg-[#e7f6ec]',
        )}
      >
        {isian.gambar ? (
          <GambarBerkas
            berkas={isian.gambar}
            alt="Foto bukti transfer"
            className="size-12 shrink-0"
          />
        ) : (
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[#e8f0fe]">
            <IkonGambar className="size-5 text-[#2563eb]" aria-hidden />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold">
            {isian.gambar?.name ?? 'Pilih foto bukti'}
          </span>
          <span className="block text-xs text-muted-foreground">
            JPG, PNG, atau PDF, maks. 2 MB
          </span>
        </span>
        <label className="inline-flex min-h-10 cursor-pointer items-center rounded-full bg-background px-4 text-sm font-semibold focus-within:ring-2 focus-within:ring-ring hover:bg-border">
          {isian.gambar ? 'Ganti foto' : 'Pilih foto'}
          <input
            type="file"
            accept={TIPE_GAMBAR.join(',')}
            className="sr-only"
            onChange={(e) => {
              pilihGambar(e.target.files[0]);
              e.target.value = '';
            }}
          />
        </label>
      </div>

      <div className="space-y-4 rounded-2xl bg-muted p-4">
        <div>
          <p className="text-sm font-semibold">Detail transfer</p>
          <p className="text-xs text-muted-foreground">
            Nominal dihitung otomatis dari tanggal transfer.
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold">Nominal yang ditransfer</p>
            <p className="flex min-h-11 items-center rounded-xl border border-success bg-background px-4 text-sm font-semibold">
              {sinkron ? formatRupiah(t.nominal) : 'Menghitung…'}
            </p>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-semibold">Tanggal transfer</p>
            <div className="flex flex-wrap gap-2">
              <ChipTanggal
                aktif={tanggal === hariIni && !pilihLain}
                onClick={() => {
                  setPilihLain(false);
                  onTanggal(hariIni);
                }}
              >
                Hari ini
              </ChipTanggal>
              <ChipTanggal
                aktif={tanggal === kemarin && !pilihLain}
                disabled={!bisaKemarin}
                onClick={() => {
                  setPilihLain(false);
                  onTanggal(kemarin);
                }}
              >
                Kemarin
              </ChipTanggal>
              {pilihLain ? (
                <Input
                  type="date"
                  aria-label="Tanggal transfer lainnya"
                  min={mulai}
                  max={hariIni}
                  value={tanggal}
                  onChange={(e) => e.target.value && onTanggal(e.target.value)}
                  className="w-auto rounded-full"
                />
              ) : (
                <ChipTanggal aktif={false} onClick={() => setPilihLain(true)}>
                  <CalendarDays className="size-4" aria-hidden /> Lainnya
                </ChipTanggal>
              )}
            </div>
          </div>
        </div>
        {!bisaKemarin && (
          <p className="text-xs text-muted-foreground">
            Gadai dimulai {formatTanggal(mulai)}, tanggal transfer tidak bisa sebelum itu.
          </p>
        )}
        {galatTagihan && <Alert variant="error">{galatTagihan}</Alert>}
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Landmark className="size-4 text-[#0b5d2a]" aria-hidden /> Ke rekening koperasi{' '}
          <span className="font-semibold text-foreground">
            {r.nama_bank} {r.nomor_rekening}
          </span>
        </p>
        <div className="space-y-3 rounded-2xl bg-background p-4">
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 size-5 shrink-0 accent-success"
              checked={isian.atas_nama_sendiri}
              onChange={(e) => ubah('atas_nama_sendiri', e.target.checked)}
            />
            <span>
              <span className="block font-semibold">Dikirim dari rekening atas nama saya</span>
              <span className="block text-xs text-muted-foreground">
                Hapus centang bila memakai rekening orang lain, lalu isi nama sesuai bukti transfer.
              </span>
            </span>
          </label>
          {!isian.atas_nama_sendiri && (
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold">
                Nama pemilik rekening<span className="text-destructive"> *</span>
              </span>
              <Input
                maxLength={100}
                placeholder="Sesuai yang tertera di bukti transfer"
                value={isian.nama_pengirim}
                onChange={(e) => ubah('nama_pengirim', e.target.value)}
                autoFocus
              />
            </label>
          )}
        </div>
      </div>

      {catatanBuka ? (
        <div className="space-y-3">
          {[
            ['no_referensi', 'No. referensi', 40, 'Ada di bukti transfer'],
            ['catatan', 'Catatan', 200, 'Catatan untuk Pengurus, tanpa nomor rekening Anda'],
          ].map(([k, label, maks, contoh]) => (
            <label key={k} className="block space-y-1.5">
              <span className="text-xs font-semibold">{label} (opsional)</span>
              <Input
                maxLength={maks}
                placeholder={contoh}
                value={isian[k]}
                onChange={(e) => ubah(k, e.target.value)}
              />
            </label>
          ))}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setCatatanBuka(true)}
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-[#0b5d2a] hover:underline"
        >
          <Plus className="size-4" aria-hidden /> Tambah no. referensi atau catatan (opsional)
        </button>
      )}

      {galat && <Alert variant="error">{galat}</Alert>}
      <Tombol onKembali={onKembali}>
        <button type="button" onClick={lanjut} disabled={!sinkron} className={kelasUtama}>
          Lanjut <ChevronRight className="size-4" aria-hidden />
        </button>
      </Tombol>
    </Kartu>
  );
}

function LangkahKonfirmasi({ g, t, r, isian, onKembali, onTerkirim }) {
  const [galat, setGalat] = useState(null);
  const [proses, setProses] = useState(false);

  const kirim = async () => {
    const fd = new FormData();
    fd.append('jenis', t.jenis);
    if (t.jenis === 'bunga') fd.append('jumlah_bulan', t.jumlah_bulan);
    fd.append('rekening_tujuan_id', r.id);
    fd.append('nominal_transfer', t.nominal);
    fd.append('tanggal_transfer', t.tanggal);
    fd.append('nama_pengirim', isian.atas_nama_sendiri ? '' : isian.nama_pengirim.trim());
    fd.append('no_referensi', isian.no_referensi.trim());
    fd.append('catatan', isian.catatan.trim());
    fd.append('gambar', isian.gambar);
    setProses(true);
    setGalat(null);
    try {
      await kirimBukti(g.kode, fd);
      onTerkirim();
    } catch (err) {
      // 409: bukti lain masih menunggu → muat ulang supaya status terbarunya yang tampil.
      if (err.status === 409) onTerkirim();
      else setGalat([err.message, ...(err.details ?? []).map((d) => d.message)].join(' '));
      setProses(false);
    }
  };

  return (
    <Kartu>
      <KepalaKonfirmasi
        spot="spot-dompet"
        judul={`Kirim bukti transfer ${formatRupiah(t.nominal)}?`}
        sub="Cek sekali lagi sebelum bukti dikirim ke Pengurus."
      />
      <Ringkasan
        baris={[
          ['Gadai', `${g.kode}, ${g.nama_barang}`],
          ['Dibayar', teksDibayar(t)],
          ['Nominal', formatRupiah(t.nominal), 'font-semibold'],
          ['Rekening tujuan', `${r.nama_bank} ${r.nomor_rekening}`],
          [
            'Tanggal transfer',
            `${formatTanggal(t.tanggal)}${t.tanggal === hariIniWib() ? ' (hari ini)' : ''}`,
          ],
          ['Nama pengirim', isian.atas_nama_sendiri ? 'Atas nama saya' : isian.nama_pengirim],
          ['Foto bukti', isian.gambar.name],
        ]}
      />
      <SetelahIni
        butir={[
          'Pengurus mengecek dana di rekening koperasi, biasanya kurang dari 1 jam kerja',
          'Setelah diterima, pembayaran tercatat dan kuitansi siap',
        ]}
      />
      {galat && <Alert variant="error">{galat}</Alert>}
      <div className="flex flex-wrap justify-between gap-3">
        <button type="button" onClick={onKembali} className={kelasAbu}>
          Kembali periksa
        </button>
        <button type="button" onClick={kirim} disabled={proses} className={kelasUtama}>
          <Send className="size-4" aria-hidden />
          {proses ? 'Mengirim…' : 'Kirim bukti'}
        </button>
      </div>
    </Kartu>
  );
}

function NotaTerkirim({ g, bukti, onRiwayat }) {
  const tahap = [
    ['Bukti terkirim', formatTanggalJam(bukti.dibuat_pada), 'bg-success'],
    ['Dicek Pengurus', 'Biasanya kurang dari 1 jam kerja', 'bg-[#2563eb]'],
    ['Tercatat & kuitansi siap', 'Anda akan dapat notifikasi', 'bg-border'],
  ];
  return (
    <Nota
      hero="hero-nota-bayar"
      judul="Bukti terkirim"
      sub="Pengurus akan mengecek dana di rekening koperasi."
      baris={[
        ['Gadai', `${g.kode}, ${g.nama_barang}`],
        ['Dibayar', teksDibayar(bukti)],
        // Back-end memisahkan bank & nomor dengan titik tengah; di UI anggota cukup spasi.
        ['Rekening tujuan', bukti.rekening.replace(' · ', ' ')],
        ['Dikirim', formatTanggalJam(bukti.dibuat_pada)],
        ['Nominal', formatRupiah(bukti.nominal_transfer), 'font-semibold'],
      ]}
      aksi={
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={onRiwayat} className={cn(kelasAbu, 'bg-background')}>
            Lihat riwayat
          </button>
          <Link to="/anggota/gadai" className={kelasUtama} autoFocus>
            Kembali ke Gadai Saya
          </Link>
        </div>
      }
    >
      <ol className="mt-4 space-y-3 rounded-2xl bg-muted p-4 text-left">
        {tahap.map(([judul, sub, warna], i) => (
          <li key={judul} className="flex gap-3">
            <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', warna)} aria-hidden />
            <span>
              <span
                className={cn(
                  'block text-sm font-semibold',
                  i === tahap.length - 1 && 'text-muted-foreground',
                )}
              >
                {judul}
              </span>
              <span className="block text-xs text-muted-foreground">{sub}</span>
            </span>
          </li>
        ))}
      </ol>
    </Nota>
  );
}

function NotaDitolak({ g, bukti, onKirimUlang }) {
  return (
    <Nota
      hero="hero-ditolak-bayar"
      judul="Bukti perlu dikirim ulang"
      sub={`Bukti ditolak Pengurus, ${formatTanggalJam(bukti.diverifikasi_pada)}. Periksa alasannya, lalu kirim bukti yang benar.`}
      baris={[
        ['Gadai', `${g.kode}, ${g.nama_barang}`],
        ['Bukti', bukti.kode],
        ['Dibayar', teksDibayar(bukti)],
        ['Nominal', formatRupiah(bukti.nominal_transfer), 'font-semibold'],
      ]}
      aksi={
        <div className="grid grid-cols-2 gap-3">
          <Link to="/anggota/asisten" className={cn(kelasAbu, 'bg-background')}>
            Tanya asisten
          </Link>
          <button type="button" onClick={onKirimUlang} className={kelasUtama} autoFocus>
            Kirim bukti ulang
          </button>
        </div>
      }
    >
      <div className="mt-4 rounded-2xl bg-destructive/10 p-4 text-left">
        <p className="text-xs font-semibold text-destructive">Alasan dari Pengurus</p>
        <p className="mt-1 text-sm font-semibold wrap-break-word">
          {bukti.alasan_tolak || 'Bukti ditolak Pengurus'}
        </p>
      </div>
    </Nota>
  );
}

const ISIAN_AWAL = {
  gambar: null,
  atas_nama_sendiri: true,
  nama_pengirim: '',
  no_referensi: '',
  catatan: '',
};

export function BayarTransferPage() {
  const { kode } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState(null);
  // pilih | transfer | unggah | konfirmasi | terkirim | ditolak
  const [langkah, setLangkah] = useState(null);
  const [tanggal, setTanggal] = useState(hariIniWib);
  const [tagihan, setTagihan] = useState(null); // { bunga, tebus } untuk `tanggal`
  const [galatTagihan, setGalatTagihan] = useState(null);
  const [jenis, setJenis] = useState(null);
  const [rekId, setRekId] = useState(null);
  const [isian, setIsian] = useState(ISIAN_AWAL);
  const g = data?.g;
  useJudul('Bayar & Tebus', g ? `${g.kode}, ${g.nama_barang}` : kode);

  const muat = useCallback(() => {
    Promise.all([ambilDetailGadai(kode), ambilRekening(), ambilBuktiSaya(kode)]).then(
      ([gadai, rekening, bukti]) => {
        setData({ g: gadai, rekening, bukti });
        setRekId((id) => id ?? rekening[0]?.id ?? null);
        setLangkah(
          bukti[0]?.status === 'menunggu'
            ? 'terkirim'
            : perluKirimUlang(bukti, gadai.riwayat)
              ? 'ditolak'
              : 'pilih',
        );
      },
      (err) => setGalat(err.message),
    );
  }, [kode]);
  useEffect(muat, [muat]);

  // Tagihan dihitung back-end per tanggal transfer; tanggal yang sama dikirim bersama bukti.
  // Tagihan lama dipertahankan sampai yang baru datang supaya langkah tidak melompat.
  const aktif = g?.status === 'gadai_aktif';
  useEffect(() => {
    if (!aktif) return undefined;
    let batal = false;
    Promise.all([
      ambilTagihan(kode, { jenis: 'bunga', jumlah_bulan: 1, tanggal }),
      ambilTagihan(kode, { jenis: 'tebus', tanggal }),
    ]).then(
      ([bunga, tebus]) => {
        if (batal) return;
        setTagihan({ bunga, tebus });
        setGalatTagihan(null);
      },
      (err) => !batal && setGalatTagihan(err.details?.[0]?.message ?? err.message),
    );
    return () => {
      batal = true;
    };
  }, [kode, aktif, tanggal]);

  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!data) return <p className="text-muted-foreground">Memuat…</p>;

  const ke = (l) => {
    setLangkah(l);
    window.scrollTo({ top: 0 });
  };
  const keDetail = () => navigate(`/anggota/gadai/${kode}`);
  const halangan = !aktif
    ? 'Gadai ini sudah selesai, pembayaran tidak bisa dikirim lagi.'
    : !data.rekening.length && !['terkirim', 'ditolak'].includes(langkah)
      ? 'Belum ada rekening koperasi yang aktif. Silakan bayar tunai di kantor koperasi.'
      : null;
  const t = jenis && tagihan?.[jenis];
  const r = data.rekening.find((x) => x.id === rekId);
  const urutan = ['pilih', 'transfer', 'unggah', 'konfirmasi'];
  // Nota terkirim muncul di atas langkah 4; ditolak: mulai lagi dari langkah 1.
  const nomor = langkah === 'terkirim' ? 4 : Math.max(urutan.indexOf(langkah), 0) + 1;
  const mulaiUlang = () => {
    setJenis(null);
    setIsian(ISIAN_AWAL);
    setTanggal(hariIniWib());
    ke('pilih');
  };

  return (
    <section className="space-y-5">
      <StripLangkah
        langkah={LANGKAH}
        aktif={nomor}
        kembali={
          nomor > 1 && urutan.includes(langkah)
            ? () => ke(urutan[nomor - 2])
            : `/anggota/gadai/${kode}`
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-3 max-sm:hidden">
        {nomor > 1 && urutan.includes(langkah) ? (
          <button
            type="button"
            onClick={() => ke(urutan[nomor - 2])}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-background px-5 text-sm font-semibold hover:bg-background/70"
          >
            <ChevronLeft className="size-4" aria-hidden /> Kembali
          </button>
        ) : (
          <Link
            to={`/anggota/gadai/${kode}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-background px-5 text-sm font-semibold hover:bg-background/70"
          >
            <ChevronLeft className="size-4" aria-hidden /> Detail gadai
          </Link>
        )}
        <Stepper langkah={LANGKAH} aktif={nomor} />
      </div>

      {halangan ? (
        <Alert>{halangan}</Alert>
      ) : langkah === 'terkirim' ? (
        <NotaTerkirim g={g} bukti={data.bukti[0]} onRiwayat={keDetail} />
      ) : langkah === 'ditolak' ? (
        <NotaDitolak g={g} bukti={data.bukti[0]} onKirimUlang={mulaiUlang} />
      ) : langkah === 'transfer' && t ? (
        <LangkahTransfer
          g={g}
          t={t}
          rekening={data.rekening}
          rekId={rekId}
          onRekening={setRekId}
          onKembali={() => ke('pilih')}
          onLanjut={() => ke('unggah')}
        />
      ) : langkah === 'unggah' && t && r ? (
        <LangkahUnggah
          t={t}
          r={r}
          isian={isian}
          setIsian={setIsian}
          tanggal={tanggal}
          mulai={g.tanggal_gadai}
          onTanggal={setTanggal}
          galatTagihan={galatTagihan}
          onKembali={() => ke('transfer')}
          onLanjut={() => ke('konfirmasi')}
        />
      ) : langkah === 'konfirmasi' && t && r && isian.gambar ? (
        <LangkahKonfirmasi
          g={g}
          t={t}
          r={r}
          isian={isian}
          onKembali={() => ke('unggah')}
          onTerkirim={muat}
        />
      ) : (
        <LangkahPilih
          g={g}
          tagihan={tagihan}
          galatTagihan={galatTagihan}
          jenis={jenis}
          onJenis={setJenis}
          onLanjut={() => ke('transfer')}
        />
      )}
    </section>
  );
}
