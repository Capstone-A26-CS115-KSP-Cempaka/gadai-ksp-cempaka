import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Clock,
  Gem,
  ReceiptText,
  Upload,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  ambilBuktiSaya,
  ambilDetailGadai,
  ambilRekening,
  ambilTagihan,
  kirimBukti,
} from '@/api/gadai';
import { formatRupiah, formatTanggal, formatTanggalJam, hariIniWib } from '@/lib/format';
import { JAM_KANTOR } from '@/lib/kantor';
import { cn } from '@/lib/utils';
import { GambarBerkas } from '../Gambar';
import { useJudul } from '../useJudul';
import { LencanaGadai } from './GadaiSayaPage';
import { lencanaGadai, rincianTebus, teksBulan } from './status';

/**
 * Bayar & Tebus anggota, satu langkah per layar (Figma "Anggota: Bayar & Tebus (disederhanakan)",
 * 3 Des 2026, menggantikan A15): pilih bunga/tebus → transfer nominal yang sudah dihitung →
 * unggah foto bukti → status verifikasi (FR-47, FR-49, BR-22 – BR-27).
 * Modul: anggota · Penanggung jawab: Hafizh
 * Nominal selalu dari back-end (GET /tagihan) dan dikirim apa adanya, sama dengan alur Pengurus.
 * Bayar bunga = 1 bulan per bukti; bulan berikutnya dikirim setelah bukti ini diperiksa (BR-24).
 */

const MAKS_GAMBAR = 2 * 1024 * 1024; // 2 MB, sama dengan back-end
const TIPE_GAMBAR = ['image/jpeg', 'image/png'];
const JUMLAH_LANGKAH = 3;

/** Bukti terakhir ditolak dan belum ada pembayaran sesudahnya: anggota perlu kirim ulang. */
function perluKirimUlang(bukti, riwayat) {
  const b = bukti[0];
  if (b?.status !== 'ditolak') return false;
  return !riwayat.some(
    (p) => p.status === 'valid' && new Date(p.tanggal_bayar) > new Date(b.diverifikasi_pada),
  );
}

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
        'inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full px-2 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        className,
      )}
    >
      {tersalin && <Check className="size-3.5" aria-hidden />}
      {tersalin ? 'Tersalin' : 'Salin'}
    </button>
  );
}

function Kemajuan({ ke }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">
        Langkah {ke} dari {JUMLAH_LANGKAH}
      </p>
      <div className="mt-2 grid grid-cols-3 gap-1.5" aria-hidden>
        {Array.from({ length: JUMLAH_LANGKAH }, (_, i) => (
          <span key={i} className={cn('h-1.5 rounded-full', i < ke ? 'bg-success' : 'bg-border')} />
        ))}
      </div>
    </div>
  );
}

/** Kartu putih di tengah; `bawah` = tombol yang menempel di dasar kartu. */
function Kartu({ children, bawah }) {
  return (
    <div className="mx-auto flex w-full max-w-155 flex-col rounded-3xl bg-background p-5 sm:p-8 lg:min-h-157">
      <div className="space-y-4">{children}</div>
      {bawah && <div className="mt-auto pt-6">{bawah}</div>}
    </div>
  );
}

const Judul = ({ children }) => (
  <h2 className="font-heading text-xl font-bold sm:text-2xl">{children}</h2>
);

function TombolKembali({ onClick }) {
  return (
    <Button
      type="button"
      variant="ghost"
      className="rounded-full px-6 text-[#0b5d2a]"
      onClick={onClick}
    >
      Kembali
    </Button>
  );
}

/** Satu pilihan di langkah 1; nominal pindah ke bawah judul di layar sempit. */
function Pilihan({ ikon: Ikon, judul, sub, nominal, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-2xl border border-border bg-muted p-4 text-left hover:border-success focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:gap-3.5 sm:px-5"
    >
      <span className="hidden size-12 shrink-0 items-center justify-center rounded-xl bg-background sm:flex">
        <Ikon className="size-5.5" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-heading font-bold">{judul}</span>
        <span className="block text-xs text-muted-foreground">{sub}</span>
        <span className="mt-1 block font-heading font-bold sm:hidden">{nominal}</span>
      </span>
      <span className="hidden font-heading text-lg font-bold whitespace-nowrap sm:block">
        {nominal}
      </span>
      <ChevronRight className="size-4 shrink-0" aria-hidden />
    </button>
  );
}

function LangkahPilih({ g, tagihan, galatTagihan, onPilih }) {
  const lencana = lencanaGadai(g, g.ambang_hari);
  const tempo =
    lencana.label === 'Lancar' ? `Jatuh tempo ${formatTanggal(g.jatuh_tempo)}` : lencana.label;
  const { bunga, tebus } = tagihan ?? {};
  return (
    <Kartu
      bawah={
        <p className="text-xs text-muted-foreground">
          Mau bayar tunai? Datang ke kantor koperasi,{' '}
          {JAM_KANTOR.charAt(0).toLowerCase() + JAM_KANTOR.slice(1)}.
        </p>
      }
    >
      <Kemajuan ke={1} />
      <Judul>Mau bayar apa?</Judul>
      {galatTagihan ? (
        <Alert variant="error">{galatTagihan}</Alert>
      ) : !tagihan ? (
        <p className="text-sm text-muted-foreground">Menghitung tagihan…</p>
      ) : (
        <>
          <Pilihan
            ikon={ReceiptText}
            judul="Bayar bunga"
            sub={`Bulan ${teksBulan(bunga)}, jatuh tempo maju ke ${formatTanggal(bunga.jatuh_tempo_baru)}`}
            nominal={formatRupiah(bunga.nominal)}
            onClick={() => onPilih('bunga')}
          />
          <Pilihan
            ikon={Gem}
            judul="Tebus barang"
            sub="Gadai selesai, barang diambil di kantor"
            nominal={formatRupiah(tebus.nominal)}
            onClick={() => onPilih('tebus')}
          />
        </>
      )}
      <p className={cn('rounded-xl px-3 py-2.5 text-xs', lencana.kelas)}>{tempo}, tanpa denda</p>
    </Kartu>
  );
}

function LangkahTransfer({ g, t, rekening, rekId, onRekening, onKembali, onLanjut }) {
  const r = rekening.find((x) => x.id === rekId);
  return (
    <Kartu
      bawah={
        <>
          <p className="text-xs text-muted-foreground">
            Biaya admin bank ditanggung anggota. Nominal yang masuk harus sama dengan tagihan.
          </p>
          <div className="mt-4 flex flex-col-reverse gap-2.5 sm:grid sm:grid-cols-[auto_1fr]">
            <TombolKembali onClick={onKembali} />
            <Button className="rounded-full" onClick={onLanjut}>
              Saya sudah transfer
            </Button>
          </div>
        </>
      }
    >
      <Kemajuan ke={2} />
      <Judul>Transfer ke rekening koperasi</Judul>
      <div className="rounded-2xl bg-secondary p-5 text-white">
        <p className="text-xs">Transfer tepat</p>
        <div className="flex flex-wrap items-center justify-between gap-x-2">
          <p className="font-heading text-2xl font-bold whitespace-nowrap text-primary sm:text-4xl">
            {formatRupiah(t.nominal)}
          </p>
          <TombolSalin
            teks={String(t.nominal)}
            label="Salin nominal transfer"
            className="text-primary"
          />
        </div>
        <p className="text-xs">
          {t.jenis === 'bunga'
            ? `Bunga bulan ${teksBulan(t)}, ${t.jumlah_bulan} bulan`
            : rincianTebus(g)}
        </p>
      </div>
      <div className="flex items-center gap-3 rounded-2xl border border-border p-4">
        <div className="min-w-0 flex-1">
          <p className="text-xs text-muted-foreground">Rekening tujuan</p>
          <p className="font-heading text-lg font-bold wrap-break-word">
            {r.nama_bank} {r.nomor_rekening}
          </p>
          <p className="text-xs wrap-break-word text-muted-foreground">a.n. {r.atas_nama}</p>
        </div>
        <TombolSalin
          teks={r.nomor_rekening}
          label={`Salin nomor rekening ${r.nama_bank}`}
          className="text-success"
        />
      </div>
      {rekening.length > 1 && (
        <div className="flex flex-wrap gap-x-4">
          {rekening
            .filter((x) => x.id !== rekId)
            .map((x) => (
              <button
                key={x.id}
                type="button"
                onClick={() => onRekening(x.id)}
                className="min-h-11 text-xs font-semibold text-success hover:underline"
              >
                Pakai rekening {x.nama_bank}
              </button>
            ))}
        </div>
      )}
    </Kartu>
  );
}

function LangkahUnggah({ g, t, rekening, onKembali, onTerkirim }) {
  const [gambar, setGambar] = useState(null);
  const [galatGambar, setGalatGambar] = useState(null);
  const [detailBuka, setDetailBuka] = useState(false);
  const [isian, setIsian] = useState({ nama_pengirim: '', no_referensi: '', catatan: '' });
  const [galat, setGalat] = useState(null);
  const [proses, setProses] = useState(false);

  const pilihGambar = (berkas) => {
    if (!berkas) return;
    const pesan = !TIPE_GAMBAR.includes(berkas.type)
      ? 'Foto harus JPG atau PNG.'
      : berkas.size > MAKS_GAMBAR
        ? 'Ukuran foto maksimal 2 MB.'
        : null;
    if (!pesan) setGambar(berkas);
    setGalatGambar(pesan);
    setGalat(null);
  };

  const kirim = async () => {
    if (!gambar) {
      setGalatGambar('Unggah foto bukti transfer.');
      return;
    }
    const fd = new FormData();
    fd.append('jenis', t.jenis);
    if (t.jenis === 'bunga') fd.append('jumlah_bulan', t.jumlah_bulan);
    fd.append('rekening_tujuan_id', rekening.id);
    fd.append('nominal_transfer', t.nominal);
    fd.append('tanggal_transfer', t.tanggal);
    for (const [k, v] of Object.entries(isian)) fd.append(k, v.trim());
    fd.append('gambar', gambar);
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

  const pilihFoto = (
    <input
      type="file"
      accept={TIPE_GAMBAR.join(',')}
      className="sr-only"
      onChange={(e) => {
        pilihGambar(e.target.files[0]);
        e.target.value = '';
      }}
    />
  );

  return (
    <Kartu
      bawah={
        <div className="flex flex-col-reverse gap-2.5 sm:grid sm:grid-cols-[auto_1fr]">
          <TombolKembali onClick={onKembali} />
          <Button className="rounded-full" loading={proses} onClick={kirim}>
            Kirim bukti
          </Button>
        </div>
      }
    >
      <Kemajuan ke={3} />
      <Judul>Unggah bukti transfer</Judul>
      <div className="grid gap-5 sm:grid-cols-[220px_1fr]">
        <div>
          {gambar ? (
            <div className="flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-success/60 bg-success/10 p-3.5">
              <GambarBerkas
                berkas={gambar}
                alt="Pratinjau bukti transfer"
                className="h-60 w-full rounded-xl bg-muted"
                pas
              />
              <label className="inline-flex min-h-11 cursor-pointer items-center rounded-full px-3 text-xs font-semibold text-success focus-within:ring-2 focus-within:ring-ring">
                Ganti foto
                {pilihFoto}
              </label>
            </div>
          ) : (
            <label
              className={cn(
                'flex min-h-60 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed bg-success/10 p-4 text-center focus-within:ring-2 focus-within:ring-ring',
                galatGambar ? 'border-destructive' : 'border-success/60',
              )}
            >
              <Upload className="size-6 text-success" aria-hidden />
              <span className="text-sm font-semibold">Pilih foto bukti</span>
              <span className="text-xs text-muted-foreground">JPG atau PNG, maks. 2 MB</span>
              {pilihFoto}
            </label>
          )}
          {galatGambar && <p className="mt-2 text-sm text-destructive">{galatGambar}</p>}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-semibold">Pastikan foto menampilkan:</p>
          <ul className="mt-3 space-y-3">
            {[
              ['Nominal', formatRupiah(t.nominal)],
              ['Rekening tujuan', `${rekening.nama_bank} ${rekening.nomor_rekening}`],
              ['Tanggal transfer', formatTanggal(t.tanggal)],
            ].map(([k, v]) => (
              <li key={k} className="flex items-center gap-2.5">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10">
                  <Check className="size-3 text-foreground" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs text-muted-foreground">{k}</span>
                  <span className="block text-sm font-semibold wrap-break-word">{v}</span>
                </span>
              </li>
            ))}
          </ul>
          {detailBuka ? (
            <div className="mt-4 space-y-3">
              {[
                ['nama_pengirim', 'Nama pengirim', 100, 'Sesuai bukti transfer'],
                ['no_referensi', 'No. referensi', 40, 'Ada di bukti transfer'],
                ['catatan', 'Catatan', 200, 'Catatan untuk Pengurus, tanpa nomor rekening Anda'],
              ].map(([k, label, maks, contoh], i) => (
                <label key={k} className="block">
                  <span className="text-xs text-muted-foreground">{label} (opsional)</span>
                  <Input
                    className="mt-1"
                    maxLength={maks}
                    placeholder={contoh}
                    value={isian[k]}
                    onChange={(e) => setIsian((s) => ({ ...s, [k]: e.target.value }))}
                    autoFocus={i === 0}
                  />
                </label>
              ))}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setDetailBuka(true)}
              className="mt-2 min-h-11 text-xs font-semibold text-success hover:underline"
            >
              + Tambah detail transfer atau catatan (opsional)
            </button>
          )}
        </div>
      </div>
      {galat && <Alert variant="error">{galat}</Alert>}
    </Kartu>
  );
}

function Bulatan({ kelas, besar, children }) {
  return (
    <span
      className={cn(
        'flex shrink-0 items-center justify-center rounded-full',
        besar ? 'size-18' : 'size-7',
        kelas,
      )}
    >
      {children}
    </span>
  );
}

function Terkirim({ bukti, onRiwayat }) {
  const tahap = [
    {
      judul: 'Bukti terkirim',
      sub: formatTanggalJam(bukti.dibuat_pada),
      ikon: <Check className="size-3.5" aria-hidden />,
      kelas: 'bg-success/10',
    },
    {
      judul: 'Dicek Pengurus',
      sub: 'Biasanya kurang dari 1 jam kerja',
      ikon: <Clock className="size-3.5" aria-hidden />,
      kelas: 'bg-warning/10',
    },
    { judul: 'Tercatat & kuitansi siap', sub: 'Anda akan dapat notifikasi', kelas: 'bg-muted' },
  ];
  return (
    <Kartu
      bawah={
        <div className="flex flex-col-reverse gap-2.5 sm:grid sm:grid-cols-2">
          <Button variant="ghost" className="rounded-full bg-muted" onClick={onRiwayat}>
            Lihat riwayat
          </Button>
          <Link
            to="/anggota/gadai"
            className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground hover:brightness-95"
          >
            Kembali ke Gadai Saya
          </Link>
        </div>
      }
    >
      <div className="flex flex-col items-center pt-2 text-center">
        <Bulatan besar kelas="bg-success/10">
          <span className="flex size-8 items-center justify-center rounded-full bg-foreground">
            <Check className="size-4 text-background" aria-hidden />
          </span>
        </Bulatan>
        <h2 className="mt-4 font-heading text-2xl font-bold">Bukti terkirim</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Pengurus akan mengecek dana di rekening koperasi.
        </p>
      </div>
      <ol className="pt-2">
        {tahap.map((s, i) => (
          <li key={s.judul} className="flex items-center gap-3.5 py-2.5">
            <Bulatan kelas={s.kelas}>{s.ikon}</Bulatan>
            <span className="min-w-0">
              <span
                className={cn(
                  'block text-sm font-semibold',
                  i === tahap.length - 1 && 'text-muted-foreground',
                )}
              >
                {s.judul}
              </span>
              <span className="block text-xs text-muted-foreground">{s.sub}</span>
            </span>
          </li>
        ))}
      </ol>
    </Kartu>
  );
}

function Ditolak({ bukti, onKirimUlang }) {
  return (
    <Kartu
      bawah={
        <div className="flex flex-col-reverse gap-2.5 sm:grid sm:grid-cols-[140px_1fr]">
          <Link
            to="/anggota/asisten"
            className="inline-flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-semibold text-[#0b5d2a] hover:bg-muted"
          >
            Tanya asisten
          </Link>
          <Button className="rounded-full" onClick={onKirimUlang}>
            Kirim bukti ulang
          </Button>
        </div>
      }
    >
      <div className="flex flex-col items-center pt-2 text-center">
        <Bulatan besar kelas="bg-destructive/10">
          <CircleAlert className="size-8 fill-foreground text-background" aria-hidden />
        </Bulatan>
        <h2 className="mt-4 font-heading text-2xl font-bold">Bukti perlu dikirim ulang</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Dicek Pengurus, {formatTanggalJam(bukti.diverifikasi_pada)}
        </p>
      </div>
      <div className="rounded-2xl bg-destructive/10 p-4 sm:px-4.5">
        <p className="font-heading font-bold wrap-break-word text-destructive">
          {bukti.alasan_tolak || 'Bukti ditolak Pengurus'}
        </p>
        <p className="mt-1.5 text-sm">
          Bukti {bukti.kode}:{' '}
          {bukti.jenis === 'tebus' ? 'tebus' : `bunga bulan ${teksBulan(bukti)}`},{' '}
          {formatRupiah(bukti.nominal_transfer)}. Perbaiki sesuai alasan di atas, lalu kirim bukti
          ulang.
        </p>
      </div>
    </Kartu>
  );
}

export function BayarTransferPage() {
  const { kode } = useParams();
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [galat, setGalat] = useState(null);
  const [langkah, setLangkah] = useState(null); // pilih | transfer | unggah | terkirim | ditolak
  const [tagihan, setTagihan] = useState(null); // { bunga, tebus } per hari ini
  const [galatTagihan, setGalatTagihan] = useState(null);
  const [jenis, setJenis] = useState(null);
  const [rekId, setRekId] = useState(null);
  const g = data?.g;
  useJudul('Bayar & Tebus', g ? `${g.kode}, ${g.nama_barang}` : kode);

  const muat = useCallback(() => {
    Promise.all([ambilDetailGadai(kode), ambilRekening(), ambilBuktiSaya(kode)]).then(
      ([gadai, rekening, bukti]) => {
        setData({ g: gadai, rekening, bukti });
        setRekId(rekening[0]?.id ?? null);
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

  // Tagihan dihitung back-end per hari ini; tanggal yang sama dikirim sebagai tanggal transfer.
  const aktif = g?.status === 'gadai_aktif';
  useEffect(() => {
    if (!aktif) return undefined;
    let batal = false;
    const tanggal = hariIniWib();
    Promise.all([
      ambilTagihan(kode, { jenis: 'bunga', jumlah_bulan: 1, tanggal }),
      ambilTagihan(kode, { jenis: 'tebus', tanggal }),
    ]).then(
      ([bunga, tebus]) => !batal && setTagihan({ bunga, tebus }),
      (err) => !batal && setGalatTagihan(err.message),
    );
    return () => {
      batal = true;
    };
  }, [kode, aktif]);

  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!data) return <p className="text-muted-foreground">Memuat…</p>;

  const keDetail = () => navigate(`/anggota/gadai/${kode}`);
  const halangan = !aktif
    ? 'Gadai ini sudah selesai, pembayaran tidak bisa dikirim lagi.'
    : langkah === 'pilih' && !data.rekening.length
      ? 'Belum ada rekening koperasi yang aktif. Silakan bayar tunai di kantor koperasi.'
      : null;
  const t = jenis && tagihan?.[jenis];
  const rekening = data.rekening.find((r) => r.id === rekId);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-3xl bg-background p-4">
        <Button variant="ghost" className="min-h-9 rounded-full bg-muted px-3" onClick={keDetail}>
          <ChevronLeft className="size-4" aria-hidden /> Kembali
        </Button>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-success/10">
          <Gem className="size-4.5 text-success" aria-hidden />
        </span>
        <div className="min-w-0 flex-1 basis-40">
          <p className="font-heading font-bold wrap-break-word">{g.nama_barang}</p>
          <p className="text-xs text-muted-foreground">
            {g.kode}, pokok {formatRupiah(g.pinjaman)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {aktif && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-600">
              <span className="size-1.5 rounded-full bg-current" aria-hidden />
              Aktif
            </span>
          )}
          <LencanaGadai gadai={g} ambang={g.ambang_hari} />
        </div>
      </div>

      {halangan ? (
        <Alert>{halangan}</Alert>
      ) : langkah === 'terkirim' ? (
        <Terkirim bukti={data.bukti[0]} onRiwayat={keDetail} />
      ) : langkah === 'ditolak' ? (
        <Ditolak bukti={data.bukti[0]} onKirimUlang={() => setLangkah('pilih')} />
      ) : langkah === 'transfer' && t ? (
        <LangkahTransfer
          g={g}
          t={t}
          rekening={data.rekening}
          rekId={rekId}
          onRekening={setRekId}
          onKembali={() => setLangkah('pilih')}
          onLanjut={() => setLangkah('unggah')}
        />
      ) : langkah === 'unggah' && t ? (
        <LangkahUnggah
          g={g}
          t={t}
          rekening={rekening}
          onKembali={() => setLangkah('transfer')}
          onTerkirim={muat}
        />
      ) : (
        <LangkahPilih
          g={g}
          tagihan={tagihan}
          galatTagihan={galatTagihan}
          onPilih={(j) => {
            setJenis(j);
            setLangkah('transfer');
          }}
        />
      )}
    </section>
  );
}
