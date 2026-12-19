import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Eye,
  EyeOff,
  FileText,
  Gem,
  Inbox,
  Info,
  Lock,
  MessageSquareText,
} from 'lucide-react';
import { ambilProfil, ubahKataSandi } from '@/api/auth';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { ModalPin } from './Pin';
import { useJudul } from './useJudul';

const TEKS_UBAH_DATA = 'Perubahan data diri dilakukan di kantor koperasi dengan membawa KTP asli.';

/**
 * Halaman Profil anggota (Figma A14): data diri, ubah kata sandi, dan FAQ. Keluar lewat sidebar/laci.
 * Modul: anggota, penanggung jawab: Hafizh.
 * Data diri hanya dibaca; perubahan dilakukan di kantor dengan KTP asli.
 */

const B = ({ children }) => <strong className="font-semibold">{children}</strong>;

/** FAQ penggunaan: satu terbuka sekaligus, isinya langkah bernomor dengan bahasa sederhana. */
const FAQ = [
  {
    ikon: Inbox,
    judul: 'Cara mengajukan gadai',
    sub: 'Dari isi data barang sampai datang ke kantor',
    ke: ['/anggota/ajukan', 'Buka Ajukan Gadai'],
    langkah: [
      <>
        Buka menu <B>Ajukan Gadai</B>. Kalau mau tahu dulu kira-kira dapat pinjaman berapa, pakai{' '}
        <B>Cek barang & estimasi</B>.
      </>,
      'Pilih jenis, merek, model, tahun beli, dan kondisi barang. Kisaran pinjaman langsung tampil.',
      'Unggah 3 foto barang dan minimal 1 dokumen, misalnya nota atau kartu garansi. Format JPG, PNG, atau PDF, maksimal 2 MB per berkas.',
      <>
        Isi jumlah pinjaman sesuai rentang yang tampil, centang persetujuan, lalu tekan <B>Kirim</B>
        .
      </>,
      <>
        Pantau di <B>Pengajuan Saya</B>. Kalau statusnya <B>Diterima</B>, bawa barang, dokumen, dan
        KTP asli ke kantor sebelum batas waktu yang tertulis.
      </>,
      <>
        Setelah barang diperiksa di kantor, gadai Anda aktif dan muncul di <B>Gadai Saya</B>.
      </>,
    ],
  },
  {
    ikon: Gem,
    judul: 'Membaca Gadai Saya',
    sub: 'Jadwal bunga, status, dan biaya tebus',
    ke: ['/anggota/gadai', 'Buka Gadai Saya'],
    langkah: [
      <>
        Buka <B>Gadai Saya</B>. Setiap barang punya satu kartu.
      </>,
      <>
        Lihat tanda di kartu: <B>Lancar</B> berarti aman, <B>Lewat … jatuh tempo</B> berarti ada
        bunga yang belum dibayar.
      </>,
      <>
        <B>Jatuh tempo berikutnya</B> adalah batas bayar bunga bulan ini. Setiap kali bunga dibayar,
        jatuh tempo mundur satu bulan.
      </>,
      <>
        <B>Biaya tebus hari ini</B> adalah jumlah yang dibayar untuk mengambil barang: pokok
        ditambah bunga yang belum dibayar.
      </>,
      <>
        Tekan <B>Lihat detail</B> untuk melihat jadwal bunga per bulan dan riwayat pembayaran.
      </>,
      'Kalau 4 jatuh tempo berturut-turut tidak dibayar, barang bisa dilelang. Bayar bunganya tepat waktu, ya.',
    ],
  },
  {
    ikon: FileText,
    judul: 'Kuitansi & surat gadai',
    sub: 'Mengunduh bukti pembayaran',
    ke: ['/anggota/gadai', 'Buka Gadai Saya'],
    langkah: [
      <>
        Buka <B>Gadai Saya</B>, lalu tekan <B>Lihat detail</B> pada barang Anda.
      </>,
      <>
        Tekan <B>Surat gadai</B>. Surat terbuka di tab baru.
      </>,
      <>
        Untuk kuitansi pembayaran, buka tab <B>Riwayat pembayaran</B>, pilih pembayarannya, lalu
        tekan <B>Cetak / Unduh kuitansi</B>.
      </>,
      <>
        Simpan sebagai PDF atau cetak lewat menu <B>Cetak</B> di browser (Ctrl+P di laptop).
      </>,
      'Kalau dokumen tidak terbuka, izinkan pop-up untuk situs ini di browser.',
    ],
  },
  {
    ikon: MessageSquareText,
    judul: 'Bertanya ke asisten',
    sub: 'Topik yang bisa dijawab asisten',
    ke: ['/anggota/asisten', 'Buka Asisten'],
    langkah: [
      <>
        Buka menu <B>Asisten</B>.
      </>,
      'Pilih salah satu topik, atau ketik pertanyaan sendiri.',
      'Asisten bisa menjawab soal bunga, masa gadai, barang yang diterima, cara tebus, lelang, dan status gadai Anda sendiri.',
      <>
        Kalau ada keluhan, tekan <B>Teruskan ke Pengurus</B> supaya ditindaklanjuti langsung.
      </>,
      'Jangan menulis NIK, kata sandi, atau nomor rekening di obrolan.',
    ],
  },
];

function Faq({ item: { ikon: Ikon, judul, sub, ke, langkah }, no, buka, onTekan }) {
  const isi = `faq-${no}`;
  return (
    <li className="rounded-2xl bg-muted">
      <h3>
        <button
          type="button"
          aria-expanded={buka}
          aria-controls={isi}
          onClick={onTekan}
          className="flex min-h-14 w-full items-center gap-3 rounded-2xl p-3 text-left hover:bg-muted/70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-border bg-background">
            <Ikon className="size-5 text-[#0b5d2a]" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">{judul}</span>
            <span className="block text-xs text-muted-foreground">{sub}</span>
          </span>
          <ChevronDown
            className={cn(
              'size-4 shrink-0 text-muted-foreground transition-transform motion-reduce:transition-none',
              buka && 'rotate-180',
            )}
            aria-hidden
          />
        </button>
      </h3>
      {/* grid 0fr → 1fr: tinggi isi beranimasi tanpa diukur; inert = tidak bisa difokus saat tertutup. */}
      <div
        id={isi}
        inert={buka ? undefined : ''}
        className={cn(
          'grid transition-[grid-template-rows] duration-300 ease-out motion-reduce:transition-none',
          buka ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
        )}
      >
        <div className="overflow-hidden">
          <ol className="space-y-2.5 px-3 pt-1 pb-3 text-sm">
            {langkah.map((l, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success/10 text-xs font-bold text-success">
                  {i + 1}
                </span>
                <span className="min-w-0 pt-0.5 wrap-break-word">{l}</span>
              </li>
            ))}
          </ol>
          <Link
            to={ke[0]}
            className="mx-3 mb-3 inline-flex min-h-11 items-center gap-1 rounded-full bg-background px-4 text-sm font-semibold text-success hover:bg-background/70"
          >
            {ke[1]} <ChevronRight className="size-4" aria-hidden />
          </Link>
        </div>
      </div>
    </li>
  );
}

// "3201********0118" → "3201 •••• •••• 0118"; NIK lengkap juga dikelompokkan 4 digit.
const tampilNik = (nik) => nik?.replace(/\*/g, '•').replace(/(.{4})(?=.)/g, '$1 ') ?? '-';
const DETIK_NIK = 30;

const kelasIkonNik =
  'inline-flex size-8 items-center justify-center rounded-full bg-muted text-foreground hover:bg-border focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';

/**
 * NIK di Profil (Figma SA-61b): bawaan tersamar dengan ikon mata tertutup. Setelah PIN benar,
 * NIK lengkap tampil dengan mata terbuka dan tombol salin, lalu tersembunyi lagi setelah 30 detik.
 * Anggota lama tanpa PIN hanya melihat versi tersamar.
 */
function NikDenganPin({ tersamar, adaPin }) {
  const [nik, setNik] = useState(null);
  const [minta, setMinta] = useState(false);
  const [tersalin, setTersalin] = useState(false);

  useEffect(() => {
    if (!nik) return;
    const t = setTimeout(() => setNik(null), DETIK_NIK * 1000);
    return () => clearTimeout(t);
  }, [nik]);

  const salin = async () => {
    await navigator.clipboard?.writeText(nik);
    setTersalin(true);
    setTimeout(() => setTersalin(false), 2000);
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-0.5 py-1.5 text-sm">
        <dt className="text-muted-foreground">NIK</dt>
        <dd className="flex min-w-0 items-center gap-1.5 font-semibold">
          <span className="wrap-break-word">{tampilNik(nik ?? tersamar)}</span>
          {nik && (
            <button
              type="button"
              onClick={salin}
              aria-label={tersalin ? 'NIK tersalin' : 'Salin NIK'}
              className={kelasIkonNik}
            >
              {tersalin ? (
                <Check className="size-4 text-success" aria-hidden />
              ) : (
                <Copy className="size-4" aria-hidden />
              )}
            </button>
          )}
          {adaPin && (
            <button
              type="button"
              onClick={() => (nik ? setNik(null) : setMinta(true))}
              aria-label={nik ? 'Sembunyikan NIK' : 'Tampilkan NIK lengkap'}
              aria-pressed={!!nik}
              className={cn(kelasIkonNik, 'bg-[#e7f6ec] text-[#0b5d2a]')}
            >
              {/* Sama dengan kata sandi: mata terbuka = NIK terlihat, tertutup = tersamar. */}
              {nik ? (
                <Eye className="size-4" aria-hidden />
              ) : (
                <EyeOff className="size-4" aria-hidden />
              )}
            </button>
          )}
        </dd>
      </div>
      {nik && (
        <p className="mb-1 flex items-center gap-2 rounded-xl bg-[#e7f6ec] px-3 py-2 text-xs font-semibold text-[#0b5d2a]">
          <Clock className="size-4 shrink-0" aria-hidden />
          NIK disembunyikan lagi otomatis dalam {DETIK_NIK} detik
        </p>
      )}
      {minta && (
        <ModalPin
          onTutup={() => setMinta(false)}
          onBerhasil={(n) => {
            setMinta(false);
            setNik(n);
          }}
        />
      )}
    </>
  );
}
const bulanTahun = (tgl) =>
  tgl
    ? new Intl.DateTimeFormat('id-ID', {
        month: 'long',
        year: 'numeric',
        timeZone: 'Asia/Jakarta',
      }).format(new Date(tgl))
    : '-';

function Baris({ label, nilai, className }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className={`min-w-0 text-right font-semibold wrap-break-word ${className ?? ''}`}>
        {nilai}
      </dd>
    </div>
  );
}

export function FormKataSandi() {
  const [isi, setIsi] = useState({ kata_sandi_lama: '', kata_sandi_baru: '' });
  const [galat, setGalat] = useState({});
  const [pesan, setPesan] = useState(null);
  const [proses, setProses] = useState(false);

  const ganti = (e) => {
    setIsi({ ...isi, [e.target.name]: e.target.value });
    setGalat({ ...galat, [e.target.name]: undefined, umum: undefined });
    setPesan(null);
  };

  const kirim = async (e) => {
    e.preventDefault();
    const g = {};
    if (!isi.kata_sandi_lama) g.kata_sandi_lama = 'Kata sandi lama wajib diisi.';
    if (isi.kata_sandi_baru.length < 8 || isi.kata_sandi_baru.length > 72)
      g.kata_sandi_baru = 'Kata sandi baru minimal 8 karakter, maksimal 72.';
    setGalat(g);
    if (Object.keys(g).length) return;
    setProses(true);
    try {
      const { message } = await ubahKataSandi(isi);
      setIsi({ kata_sandi_lama: '', kata_sandi_baru: '' });
      setPesan(message);
    } catch (err) {
      const perKolom = Object.fromEntries(err.details.map((d) => [d.field, d.message]));
      setGalat(Object.keys(perKolom).length ? perKolom : { umum: err.message });
    } finally {
      setProses(false);
    }
  };

  const kolom = (name, label, placeholder, autoComplete) => (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input
        id={name}
        name={name}
        type="password"
        ikon={Lock}
        value={isi[name]}
        onChange={ganti}
        placeholder={placeholder}
        autoComplete={autoComplete}
        maxLength={72}
        invalid={!!galat[name]}
        aria-describedby={galat[name] ? `${name}-galat` : undefined}
      />
      {galat[name] && (
        <p id={`${name}-galat`} className="text-sm text-destructive">
          {galat[name]}
        </p>
      )}
    </div>
  );

  return (
    <form onSubmit={kirim} noValidate className="flex flex-1 flex-col gap-4">
      {kolom('kata_sandi_lama', 'Kata sandi lama', '', 'current-password')}
      {kolom('kata_sandi_baru', 'Kata sandi baru', 'Minimal 8 karakter', 'new-password')}
      {galat.umum && <Alert variant="error">{galat.umum}</Alert>}
      {pesan && <Alert variant="success">{pesan}</Alert>}
      <Button type="submit" variant="secondary" loading={proses} className="mt-auto rounded-full">
        Simpan Kata Sandi
      </Button>
    </form>
  );
}

export function ProfilPage() {
  useJudul('Profil', 'Akun dan keamanan');
  const [profil, setProfil] = useState(null);
  const [galat, setGalat] = useState(null);
  // ?panduan=N dari tombol banner: buka FAQ ke-N lalu gulir ke sana.
  const [cari] = useSearchParams();
  const panduan = cari.get('panduan');
  const [faqBuka, setFaqBuka] = useState(panduan === null ? null : Number(panduan));

  useEffect(() => {
    ambilProfil().then(setProfil, (err) => setGalat(err.message));
  }, []);

  useEffect(() => {
    if (panduan !== null) document.getElementById('judul-faq')?.scrollIntoView({ block: 'start' });
  }, [panduan]);

  const a = profil?.anggota;
  const nama = a?.nama_sesuai_ktp ?? profil?.username ?? '';
  const inisial = nama
    .split(/\s+/)
    .map((k) => k[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="flex flex-col gap-4">
        <section className="rounded-3xl bg-background p-5 sm:p-6" aria-labelledby="judul-data-diri">
          <h2 id="judul-data-diri" className="sr-only">
            Data diri
          </h2>
          {galat && <Alert variant="error">{galat}</Alert>}
          {!profil && !galat && <p className="text-sm text-muted-foreground">Memuat profil…</p>}
          {profil && (
            <>
              <div className="flex items-center gap-3">
                <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-[#e7f6ec] font-heading text-lg font-bold text-[#0b5d2a]">
                  {inisial}
                </span>
                <div className="min-w-0">
                  <p className="font-heading text-lg font-bold wrap-break-word">{nama}</p>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-semibold text-success">
                    <span className="size-1.5 rounded-full bg-current" aria-hidden /> Akun Aktif
                  </span>
                </div>
              </div>
              <dl className="mt-4">
                <Baris
                  label="Kode anggota"
                  nilai={a?.kode_anggota ?? '-'}
                  className="text-success"
                />
                <Baris label="Nama sesuai KTP" nilai={a?.nama_sesuai_ktp ?? '-'} />
                <NikDenganPin tersamar={a?.nik_tersamar} adaPin={a?.ada_pin} />
                <Baris label="Alamat" nilai={a?.alamat ?? '-'} />
                <Baris label="Nomor HP" nilai={a?.nomor_telepon ?? '-'} />
                <Baris
                  label="Anggota sejak"
                  nilai={bulanTahun(a?.diverifikasi_pada ?? a?.dibuat_pada)}
                />
                <Baris label="Nama pengguna" nilai={profil.username} />
              </dl>
              <p className="mt-3 flex gap-2 rounded-2xl bg-[#e8f0fe] p-3 text-xs text-foreground">
                <Info className="size-4 shrink-0 text-[#2563eb]" aria-hidden />
                {TEKS_UBAH_DATA}
              </p>
            </>
          )}
        </section>

        <section
          className="flex flex-1 flex-col rounded-3xl bg-background p-5 sm:p-6"
          aria-labelledby="judul-sandi"
        >
          <h2 id="judul-sandi" className="mb-4 font-heading font-bold">
            Ubah kata sandi
          </h2>
          <FormKataSandi />
        </section>
      </div>

      <div className="flex flex-col gap-4">
        <section
          className="flex-1 rounded-3xl bg-background p-5 sm:p-6"
          aria-labelledby="judul-faq"
        >
          <h2 id="judul-faq" className="mb-4 font-heading font-bold">
            Panduan penggunaan
          </h2>
          <ul className="space-y-2">
            {FAQ.map((item, i) => (
              <Faq
                key={item.judul}
                item={item}
                no={i}
                buka={faqBuka === i}
                onTekan={() => setFaqBuka(faqBuka === i ? null : i)}
              />
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
