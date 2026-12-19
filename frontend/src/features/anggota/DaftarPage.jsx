import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Crop,
  IdCard,
  Lock,
  Send,
  SquareCheck,
  Sun,
  UserX,
  X,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Merek } from '@/components/layout/Merek';
import { NavbarMobile, PilBantuan } from '@/components/layout/NavbarMobile';
import { daftar } from '@/api/pendaftaran';
import { formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  KepalaKonfirmasi,
  KotakSetuju,
  Nota,
  Ringkasan,
  SetelahIni,
  Stepper,
  StripLangkah,
  kelasAbu,
  kelasUtama,
} from './Alur';
import { GambarBerkas } from './Gambar';
import { IsianPin, rapikanPin } from './Pin';
import { srcIlustrasi } from './Ilustrasi';

/**
 * Halaman pendaftaran anggota baru + unggah foto KTP (FR-41, BR-10).
 * Penanggung jawab: Hafizh. Acuan tampilan: Figma SA-01..SA-05 (4 langkah, panduan foto KTP,
 * nota terkirim) dan SA-03b Buat PIN (layar kedua langkah 3 Akun). Aturan validasi sama dengan skema Joi di back-end (pendaftaran.validation.js).
 */

const MAKS_KTP = 2 * 1024 * 1024; // 2 MB (FR-41)
const LANGKAH = ['Data diri', 'Foto KTP', 'Akun', 'Konfirmasi'];
// Layar di dalam form: 1 data diri, 2 foto KTP, 3 akun, 4 buat PIN, 5 konfirmasi.
// Buat PIN masih bagian langkah 3 Akun di stepper (Figma SA-03b).
const keStepper = (layar) => (layar >= 4 ? layar - 1 : layar);
// Kolom yang diperiksa sebelum pindah dari layar 1–4 (indeks = layar - 1).
const KOLOM = [
  ['nama_sesuai_ktp', 'nik', 'alamat', 'nomor_telepon'],
  ['ktp'],
  ['username', 'password', 'ulangi_password'],
  ['pin', 'ulangi_pin'],
];

// NIK dan nomor HP boleh diketik berspasi atau bertanda hubung; yang dikirim hanya angkanya.
const hanyaAngka = (v = '') => v.replace(/[\s-]/g, '');
const panjangAntara = (v, min, maks) => v.trim().length >= min && v.trim().length <= maks;

const ATURAN = {
  nama_sesuai_ktp: {
    validate: (v) =>
      panjangAntara(v, 1, 100) || 'Nama sesuai KTP wajib diisi, maksimal 100 karakter.',
  },
  nik: { validate: (v) => /^\d{16}$/.test(hanyaAngka(v)) || 'NIK harus 16 digit angka.' },
  alamat: { validate: (v) => panjangAntara(v, 10, 200) || 'Alamat wajib diisi, 10–200 karakter.' },
  nomor_telepon: {
    validate: (v) =>
      /^08\d{8,11}$/.test(hanyaAngka(v)) || 'Nomor HP harus diawali 08, 10–13 digit.',
  },
  ktp: {
    validate: (berkas) => {
      const f = berkas?.[0];
      if (!f) return 'Foto KTP wajib diunggah.';
      if (!['image/jpeg', 'image/png'].includes(f.type) || f.size > MAKS_KTP) {
        return 'Foto lebih dari 2 MB atau bukan JPG/PNG. Pilih foto lain.';
      }
      return true;
    },
  },
  username: {
    validate: (v) =>
      /^[A-Za-z0-9._]{3,50}$/.test(v) ||
      'Nama pengguna 3–50 karakter: huruf, angka, titik, atau garis bawah.',
  },
  password: {
    validate: (v) =>
      (v.length >= 8 && v.length <= 72) || 'Kata sandi minimal 8 karakter, maksimal 72.',
  },
  ulangi_password: {
    validate: (v, semua) => v === semua.password || 'Kata sandi tidak sama.',
  },
  pin: { validate: (v) => /^\d{6}$/.test(v) || 'PIN harus 6 digit angka.' },
  ulangi_pin: { validate: (v, semua) => v === semua.pin || 'PIN tidak sama.' },
  setuju: { required: 'Centang persetujuan penggunaan data.' },
};

/**
 * Pembungkus label + kolom + pesan galat/petunjuk di bawahnya (pola "Isian belum benar" di Figma).
 * @param {{ id: string, label: string, galat?: {message: string}, petunjuk?: string, children: any }} props
 */
function Kolom({ id, label, galat, petunjuk, children }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="max-sm:text-xs max-sm:font-semibold">
        {label}
      </Label>
      {children}
      {galat ? (
        <p className="text-sm text-destructive">{galat.message}</p>
      ) : (
        petunjuk && <p className="text-xs text-muted-foreground">{petunjuk}</p>
      )}
    </div>
  );
}

/** Kartu putih satu langkah: judul, satu kalimat, isi. */
function KartuLangkah({ judul, sub, children }) {
  return (
    <div className="space-y-4 rounded-3xl bg-background p-5 max-sm:px-4 max-sm:py-6 sm:p-6">
      {judul && (
        <div>
          <h2 className="text-xl font-bold max-sm:text-lg max-sm:leading-6">{judul}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{sub}</p>
        </div>
      )}
      {children}
    </div>
  );
}

/** Contoh KTP gambar sederhana untuk slide perbandingan. */
function ContohKtp({ className }) {
  return (
    <span
      className={cn('flex h-16 w-26 items-center gap-2 rounded-lg bg-[#2563eb] p-2', className)}
    >
      <span className="flex h-full w-6 items-center justify-center rounded bg-white/90">
        <IdCard className="size-3 text-[#2563eb]" aria-hidden />
      </span>
      <span className="flex-1 space-y-1">
        <span className="block h-1 w-full rounded bg-white/80" />
        <span className="block h-1 w-3/4 rounded bg-white/80" />
        <span className="block h-1 w-full rounded bg-white/80" />
      </span>
    </span>
  );
}

/**
 * Panduan foto KTP 2 slide (Figma SA-02a, SA-02b). Slide 2 punya tombol pilih foto.
 * @param {{ onTutup: () => void }} props
 */
function PanduanKtp({ onTutup }) {
  const [slide, setSlide] = useState(0);
  const tombolGeser =
    'absolute top-1/2 hidden size-13 -translate-y-1/2 items-center justify-center rounded-2xl bg-background shadow-sm disabled:opacity-50 sm:flex';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-panduan"
        className="relative w-full max-w-120 rounded-3xl bg-background px-5 pt-10 pb-6 text-center sm:px-7"
      >
        <button
          type="button"
          onClick={onTutup}
          aria-label="Tutup panduan"
          className="absolute top-3 right-3 inline-flex size-11 items-center justify-center rounded-full hover:bg-muted"
        >
          <X className="size-5" />
        </button>
        <button
          type="button"
          onClick={() => setSlide(0)}
          disabled={slide === 0}
          aria-label="Slide sebelumnya"
          className={cn(tombolGeser, '-left-19')}
        >
          <ChevronLeft className="size-5" />
        </button>
        <button
          type="button"
          onClick={() => setSlide(1)}
          disabled={slide === 1}
          aria-label="Slide berikutnya"
          className={cn(tombolGeser, '-right-19')}
        >
          <ChevronRight className="size-5" />
        </button>

        {slide === 0 ? (
          <>
            <h2 id="judul-panduan" className="text-xl font-bold">
              Foto KTP Anda
            </h2>
            <p className="mt-3 text-sm text-muted-foreground">
              Agar Pengurus bisa memverifikasi data Anda, foto KTP dengan jelas.
            </p>
            <img src={srcIlustrasi('panduan-ktp')} alt="" className="mx-auto mt-6 size-55" />
            <ul className="mt-6 space-y-2.5 rounded-2xl border border-success p-4 text-left text-sm">
              {[
                [Sun, 'Foto di tempat yang terang'],
                [SquareCheck, 'KTP dalam kondisi baik: terbaca, tidak tertekuk atau rusak'],
                [Crop, 'Seluruh sisi KTP terlihat, tidak terpotong'],
                [UserX, 'Foto KTP saja, jangan selfie'],
              ].map(([Ikon, teks]) => (
                <li key={teks} className="flex gap-3">
                  <Ikon className="mt-0.5 size-4 shrink-0 text-[#0b5d2a]" aria-hidden />
                  {teks}
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setSlide(1)}
              className={cn(kelasUtama, 'mt-5 w-full sm:hidden')}
            >
              Lanjut
            </button>
          </>
        ) : (
          <>
            <h2 id="judul-panduan" className="text-xl font-bold">
              Contoh foto KTP
            </h2>
            <p className="mt-3 text-sm text-muted-foreground">Bandingkan sebelum mengunggah.</p>
            <div className="mx-auto mt-4 flex h-34 max-w-60 items-center justify-center rounded-2xl bg-muted">
              <ContohKtp className="scale-150" />
            </div>
            <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-success/10 px-2.5 py-0.5 text-xs font-semibold text-success">
              Jelas & utuh
            </span>
            <div className="mt-4 grid grid-cols-2 gap-4">
              <div>
                <div className="flex h-32 items-center justify-center rounded-2xl bg-muted">
                  <ContohKtp className="scale-125 blur-[3px]" />
                </div>
                <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-semibold text-destructive">
                  <X className="size-3" aria-hidden /> Buram
                </span>
              </div>
              <div>
                <div className="flex h-32 items-center overflow-hidden rounded-2xl bg-muted">
                  <ContohKtp className="ml-auto translate-x-8 scale-125" />
                </div>
                <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-semibold text-destructive">
                  <X className="size-3" aria-hidden /> Terpotong
                </span>
              </div>
            </div>
            <label
              htmlFor="ktp"
              onClick={onTutup}
              className={cn(kelasUtama, 'mt-5 w-full cursor-pointer')}
            >
              Pilih foto KTP
            </label>
          </>
        )}
        <div className="mt-5 flex justify-center gap-1.5" aria-hidden>
          {[0, 1].map((i) => (
            <span
              key={i}
              className={cn(
                'h-1.5 rounded-full',
                slide === i ? 'w-6 bg-[#0b5d2a]' : 'w-1.5 bg-border',
              )}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Formulir 4 langkah: data diri, foto KTP, akun, konfirmasi. Semua langkah tetap terpasang
 * (hanya disembunyikan) supaya berkas KTP tidak hilang saat bolak-balik.
 * Tiga keadaan NFR-01: tombol Kirim berputar saat diproses, nota saat berhasil,
 * pesan merah saat gagal. Galat per kolom dari back-end ditaruh di bawah kolomnya.
 */
export function DaftarPage() {
  const navigate = useNavigate();
  const [langkah, setLangkah] = useState(1);
  const [panduan, setPanduan] = useState(false);
  const [sudahPanduan, setSudahPanduan] = useState(false);
  const [galat, setGalat] = useState(null);
  const [hasil, setHasil] = useState(null);
  const {
    register,
    handleSubmit,
    trigger,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    defaultValues: {
      nama_sesuai_ktp: '',
      nik: '',
      alamat: '',
      nomor_telepon: '',
      username: '',
      password: '',
      ulangi_password: '',
      pin: '',
      ulangi_pin: '',
      setuju: false,
    },
  });

  const ktp = watch('ktp')?.[0];
  const nik = hanyaAngka(watch('nik'));
  const daftarNik = register('nik', ATURAN.nik);
  // Kotak PIN hanya menerima angka, berhenti di 6 digit.
  const daftarPin = (nama) => {
    const r = register(nama, ATURAN[nama]);
    return {
      ...r,
      onChange: (e) => {
        e.target.value = rapikanPin(e.target.value);
        return r.onChange(e);
      },
    };
  };

  const ke = (n) => {
    setLangkah(n);
    // Panduan foto tampil sekali saat pertama kali masuk langkah Foto KTP.
    if (n === 2 && !ktp && !sudahPanduan) {
      setPanduan(true);
      setSudahPanduan(true);
    }
    window.scrollTo({ top: 0 });
  };
  const lanjut = async () => {
    if (await trigger(KOLOM[langkah - 1])) ke(langkah + 1);
  };

  const kirim = async (nilai) => {
    setGalat(null);
    const data = new FormData();
    data.append('nama_sesuai_ktp', nilai.nama_sesuai_ktp.trim());
    data.append('nik', hanyaAngka(nilai.nik));
    data.append('alamat', nilai.alamat.trim());
    data.append('nomor_telepon', hanyaAngka(nilai.nomor_telepon));
    data.append('username', nilai.username);
    data.append('password', nilai.password);
    data.append('pin', nilai.pin);
    data.append('setuju', 'true');
    data.append('ktp', nilai.ktp[0]);
    try {
      setHasil({ ...(await daftar(data)), dikirim: new Date() });
    } catch (err) {
      err.details.forEach((d) => setError(d.field, { message: d.message }));
      // Kembali ke langkah pertama yang punya kolom bermasalah.
      const i = KOLOM.findIndex((k) => err.details.some((d) => k.includes(d.field)));
      if (i >= 0) setLangkah(i + 1);
      setGalat(err.message);
    }
  };

  const tombolLanjut = (
    <button type="button" onClick={lanjut} className={cn(kelasUtama, 'max-sm:w-full')}>
      Lanjut <ChevronRight className="size-4" aria-hidden />
    </button>
  );
  const tombolKembali = (
    <button type="button" onClick={() => ke(langkah - 1)} className={cn(kelasAbu, 'max-sm:hidden')}>
      Kembali
    </button>
  );

  return (
    <main className="min-h-dvh bg-muted sm:px-10 sm:py-6">
      <NavbarMobile sub="Calon anggota" className="sm:hidden">
        <PilBantuan />
      </NavbarMobile>
      <div className="px-4 pt-5 pb-7 sm:contents">
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-4xl bg-background py-2 pr-3 pl-4 max-sm:hidden sm:pl-6">
          <Merek subjudul="Portal Anggota" terang />
          <p className="flex items-center gap-3 text-sm text-muted-foreground">
            <span className="hidden sm:inline">Sudah punya akun?</span>
            <Link to="/masuk" className={cn(kelasAbu, 'min-h-11 px-4 text-foreground')}>
              Masuk
            </Link>
          </p>
        </header>

        <StripLangkah
          langkah={langkah === 4 ? LANGKAH.map((l, i) => (i === 2 ? 'Buat PIN' : l)) : LANGKAH}
          aktif={keStepper(langkah)}
          kembali={langkah === 1 ? '/masuk' : () => ke(langkah - 1)}
        />
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 max-sm:hidden">
          {langkah === 1 ? (
            <Link
              to="/masuk"
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-background px-5 text-sm font-semibold hover:bg-background/70"
            >
              <ChevronLeft className="size-4" aria-hidden /> Kembali ke login
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => ke(langkah - 1)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-background px-5 text-sm font-semibold hover:bg-background/70"
            >
              <ChevronLeft className="size-4" aria-hidden /> Kembali
            </button>
          )}
          <Stepper langkah={LANGKAH} aktif={keStepper(langkah)} />
        </div>

        <form
          onSubmit={handleSubmit(kirim)}
          noValidate
          className="mx-auto mt-6 w-full max-w-160 space-y-4 max-sm:mt-5"
        >
          <h1 className="sr-only">Daftar anggota baru</h1>
          {galat && <Alert variant="error">{galat}</Alert>}

          <div className={cn(langkah !== 1 && 'hidden')}>
            <KartuLangkah
              judul="Data diri sesuai KTP"
              sub="Isi persis seperti yang tertulis di KTP."
            >
              <Kolom id="nama_sesuai_ktp" label="Nama sesuai KTP" galat={errors.nama_sesuai_ktp}>
                <Input
                  id="nama_sesuai_ktp"
                  autoComplete="name"
                  placeholder="Dewi Anggraini"
                  invalid={!!errors.nama_sesuai_ktp}
                  {...register('nama_sesuai_ktp', ATURAN.nama_sesuai_ktp)}
                />
              </Kolom>
              <Kolom id="nik" label="NIK" galat={errors.nik} petunjuk="16 digit angka">
                <Input
                  id="nik"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={16}
                  placeholder="3201041288030007"
                  invalid={!!errors.nik}
                  {...daftarNik}
                  // Hanya angka, berhenti di 16 digit.
                  onChange={(e) => {
                    e.target.value = e.target.value.replace(/\D/g, '').slice(0, 16);
                    daftarNik.onChange(e);
                  }}
                />
              </Kolom>
              <Kolom id="alamat" label="Alamat" galat={errors.alamat}>
                <Input
                  id="alamat"
                  autoComplete="street-address"
                  placeholder="Jl. Melati No. 8, Mejayan"
                  invalid={!!errors.alamat}
                  {...register('alamat', ATURAN.alamat)}
                />
              </Kolom>
              <Kolom
                id="nomor_telepon"
                label="Nomor HP"
                galat={errors.nomor_telepon}
                petunjuk="Diawali 08, 10–13 digit"
              >
                <Input
                  id="nomor_telepon"
                  type="tel"
                  autoComplete="tel"
                  placeholder="0812 3456 7890"
                  invalid={!!errors.nomor_telepon}
                  {...register('nomor_telepon', ATURAN.nomor_telepon)}
                />
              </Kolom>
              <div className="flex justify-end">
                {/* Langkah 1 di HP: tombol tetap di kanan (Figma MSA-01). */}
                <button type="button" onClick={lanjut} className={kelasUtama}>
                  Lanjut <ChevronRight className="size-4" aria-hidden />
                </button>
              </div>
            </KartuLangkah>
          </div>

          <div className={cn(langkah !== 2 && 'hidden')}>
            <KartuLangkah judul="Unggah foto KTP" sub="Foto jelas, JPG/PNG, maks. 2 MB.">
              <div className="space-y-1.5">
                <div
                  className={cn(
                    'flex flex-wrap items-center gap-4 rounded-2xl bg-muted p-4',
                    errors.ktp && 'ring-2 ring-destructive',
                  )}
                >
                  {/* Foto tetap ditampilkan walau ditolak, supaya anggota tahu foto mana yang salah. */}
                  {ktp?.type.startsWith('image/') ? (
                    <GambarBerkas berkas={ktp} alt="Foto KTP" className="h-19 w-30 shrink-0" />
                  ) : (
                    <span className="flex h-19 w-30 shrink-0 items-center justify-center rounded-xl bg-[#e8f0fe] text-[#2563eb]">
                      <IdCard className="size-6" aria-hidden />
                    </span>
                  )}
                  <div className="min-w-0 flex-1 basis-32 text-sm">
                    <p className="truncate font-semibold">{ktp ? ktp.name : 'Belum ada foto'}</p>
                    <p className="text-xs text-muted-foreground">
                      {ktp
                        ? `${(ktp.size / 1024 / 1024).toLocaleString('id-ID', {
                            maximumFractionDigits: 1,
                          })} MB, ${ktp.type === 'image/png' ? 'PNG' : 'JPG'}`
                        : 'JPG/PNG, maks. 2 MB'}
                    </p>
                  </div>
                  <input
                    id="ktp"
                    type="file"
                    accept="image/jpeg,image/png"
                    className="peer sr-only"
                    {...register('ktp', ATURAN.ktp)}
                  />
                  <label
                    htmlFor="ktp"
                    className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-background px-4 text-sm font-semibold hover:bg-background/70 peer-focus-visible:ring-2 peer-focus-visible:ring-ring"
                  >
                    {ktp ? 'Ganti foto' : 'Pilih foto'}
                  </label>
                </div>
                {errors.ktp && <p className="text-sm text-destructive">{errors.ktp.message}</p>}
              </div>
              <p className="flex gap-3 rounded-2xl bg-[#fef4e2] p-4 text-sm">
                <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />
                <span>
                  Pastikan seluruh sisi KTP terlihat, tidak buram, dan tidak terpotong. Jangan
                  unggah selfie.{' '}
                  <button
                    type="button"
                    onClick={() => setPanduan(true)}
                    className="font-semibold text-[#0b5d2a] underline"
                  >
                    Lihat panduan
                  </button>
                </span>
              </p>
              <p className="flex gap-3 rounded-2xl bg-muted p-4 text-sm">
                <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                Foto KTP disimpan dengan aman dan hanya dilihat Pengurus untuk verifikasi.
              </p>
              <div className="flex justify-end gap-3 max-sm:flex-col">
                {tombolKembali}
                {tombolLanjut}
              </div>
            </KartuLangkah>
          </div>

          <div className={cn(langkah !== 3 && 'hidden')}>
            <KartuLangkah
              judul="Buat akun"
              sub="Nama pengguna dan kata sandi untuk masuk ke portal."
            >
              <Kolom
                id="username"
                label="Nama pengguna"
                galat={errors.username}
                petunjuk="3–50 karakter: huruf, angka, titik, atau garis bawah"
              >
                <Input
                  id="username"
                  autoComplete="username"
                  placeholder="dewi.anggraini"
                  invalid={!!errors.username}
                  {...register('username', ATURAN.username)}
                />
              </Kolom>
              <Kolom
                id="password"
                label="Kata sandi"
                galat={errors.password}
                petunjuk="Minimal 8 karakter"
              >
                <Input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  invalid={!!errors.password}
                  {...register('password', ATURAN.password)}
                />
              </Kolom>
              <Kolom id="ulangi_password" label="Ulangi kata sandi" galat={errors.ulangi_password}>
                <Input
                  id="ulangi_password"
                  type="password"
                  autoComplete="new-password"
                  invalid={!!errors.ulangi_password}
                  {...register('ulangi_password', ATURAN.ulangi_password)}
                />
              </Kolom>
              <div className="flex justify-end gap-3 max-sm:flex-col">
                {tombolKembali}
                {tombolLanjut}
              </div>
            </KartuLangkah>
          </div>

          <div className={cn(langkah !== 4 && 'hidden')}>
            <KartuLangkah
              judul="Buat PIN keamanan"
              sub="PIN 6 digit dipakai untuk membuka NIK dan data penting di Profil Anda."
            >
              <Kolom id="pin" label="Buat PIN" galat={errors.pin}>
                <IsianPin
                  id="pin"
                  nilai={watch('pin')}
                  invalid={!!errors.pin}
                  {...daftarPin('pin')}
                />
              </Kolom>
              <Kolom id="ulangi_pin" label="Ulangi PIN" galat={errors.ulangi_pin}>
                <IsianPin
                  id="ulangi_pin"
                  nilai={watch('ulangi_pin')}
                  invalid={!!errors.ulangi_pin}
                  {...daftarPin('ulangi_pin')}
                />
              </Kolom>
              <ul className="list-disc space-y-1 rounded-2xl bg-[#e7f6ec] py-3 pr-4 pl-8 text-sm text-[#0b5d2a]">
                <li>Hindari tanggal lahir atau angka berurutan (123456).</li>
                <li>PIN berbeda dari kata sandi dan tidak pernah diminta Pengurus.</li>
              </ul>
              <div className="flex justify-end gap-3 max-sm:flex-col">
                {tombolKembali}
                {tombolLanjut}
              </div>
            </KartuLangkah>
          </div>

          <div className={cn(langkah !== 5 && 'hidden')}>
            <KartuLangkah>
              <KepalaKonfirmasi
                spot="spot-ktp"
                judul={`Kirim pendaftaran ${watch('nama_sesuai_ktp').trim() || ''}?`}
                sub="Cek sekali lagi. Data ini akan diverifikasi Pengurus."
              />
              {/* NIK disamarkan seperti di desain. */}
              <Ringkasan
                baris={[
                  ['Nama sesuai KTP', watch('nama_sesuai_ktp'), 'font-semibold'],
                  [
                    'NIK',
                    nik.length === 16 ? `${nik.slice(0, 4)} •••• •••• ${nik.slice(12)}` : '-',
                  ],
                  ['PIN keamanan', watch('pin').length === 6 ? '•••••• sudah dibuat' : '-'],
                  ['Alamat', watch('alamat')],
                  ['Nomor HP', watch('nomor_telepon')],
                  ['Foto KTP', ktp ? `${ktp.name} ✓` : '-'],
                  ['Nama pengguna', watch('username') || '-'],
                ]}
              />
              <KotakSetuju galat={errors.setuju?.message} {...register('setuju', ATURAN.setuju)}>
                Saya setuju data diri (nama, NIK, foto KTP, alamat, nomor HP) digunakan hanya untuk
                keanggotaan KSP Cempaka dan disimpan dengan aman.
              </KotakSetuju>
              <SetelahIni
                butir={[
                  'Pengurus memverifikasi data dan foto KTP, biasanya 1 hari kerja',
                  'Anda tetap bisa masuk untuk melihat status pendaftaran',
                ]}
              />
              <div className="flex flex-wrap justify-between gap-3 max-sm:flex-col max-sm:gap-2.5">
                <button type="button" onClick={() => ke(1)} className={kelasAbu}>
                  Kembali periksa
                </button>
                <button type="submit" disabled={isSubmitting} className={kelasUtama}>
                  <Send className="size-4" aria-hidden />
                  {isSubmitting ? 'Mengirim…' : 'Kirim pendaftaran'}
                </button>
              </div>
            </KartuLangkah>
          </div>
        </form>

        {panduan && <PanduanKtp onTutup={() => setPanduan(false)} />}

        {hasil && (
          <Nota
            hero="hero-nota-daftar"
            judul="Pendaftaran terkirim"
            sub="Pengurus akan memverifikasi data dan foto KTP Anda."
            baris={[
              ['Nomor pendaftaran', hasil.kode, 'font-heading font-bold'],
              ['Nama', watch('nama_sesuai_ktp').trim()],
              ['Dikirim', formatTanggalJam(hasil.dikirim)],
              ['Status', 'Menunggu verifikasi', 'font-semibold text-[#2563eb]'],
            ]}
            catatan="Simpan nomor ini bila ingin menanyakan status di kantor koperasi."
            aksi={
              <button
                type="button"
                autoFocus
                onClick={() => navigate('/masuk')}
                className={cn(kelasUtama, 'w-full')}
              >
                Lihat status
              </button>
            }
          />
        )}
      </div>
    </main>
  );
}
