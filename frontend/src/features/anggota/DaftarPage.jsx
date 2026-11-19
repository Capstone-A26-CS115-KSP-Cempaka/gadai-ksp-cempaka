import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, Link } from 'react-router-dom';
import {
  Check,
  CircleCheck,
  IdCard,
  Info,
  Lock,
  MapPin,
  Phone,
  Upload,
  User,
  UserPlus,
} from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Modal } from '@/components/ui/modal';
import { Merek } from '@/components/layout/Merek';
import { daftar } from '@/api/pendaftaran';
import { cn } from '@/lib/utils';

/**
 * Halaman pendaftaran anggota baru + unggah foto KTP (FR-41, BR-10).
 * Penanggung jawab: Hafizh. Acuan tampilan: Figma "A02 Daftar — Data diri & KTP",
 * "A02b Daftar — Akun & Kirim", dan "A Modal — Pendaftaran Terkirim".
 * Aturan validasi sama dengan skema Joi di back-end (pendaftaran.validation.js).
 */

const MAKS_KTP = 2 * 1024 * 1024; // 2 MB (FR-41)
const KOLOM_LANGKAH_1 = ['nama_sesuai_ktp', 'nik', 'alamat', 'nomor_telepon', 'ktp'];
const TAHAP = [
  ['Data diri', 'Data diri sesuai KTP'],
  ['Unggah KTP', 'Foto jelas, JPG/PNG, maks. 2 MB'],
  ['Akun', 'Nama pengguna & kata sandi'],
  ['Setuju & kirim', 'Persetujuan penggunaan data'],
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
  setuju: { required: 'Centang persetujuan penggunaan data.' },
};

/**
 * Pembungkus label + kolom + pesan galat/petunjuk di bawahnya (pola "Isian belum benar" di Figma).
 * @param {{ id: string, label: string, galat?: {message: string}, petunjuk?: string, children: any }} props
 */
function Kolom({ id, label, galat, petunjuk, children }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {galat ? (
        <p className="text-sm text-destructive">{galat.message}</p>
      ) : (
        petunjuk && <p className="text-xs text-muted-foreground">{petunjuk}</p>
      )}
    </div>
  );
}

/** Judul bagian bernomor, mis. "① Data diri" di Figma. */
function JudulBagian({ nomor, children }) {
  return (
    <h2 className="flex items-center gap-2 text-lg font-bold">
      <span className="flex size-6 items-center justify-center rounded-full bg-secondary text-xs text-primary">
        {nomor}
      </span>
      {children}
    </h2>
  );
}

/**
 * Formulir dua langkah: (1) data diri + foto KTP, (2) akun + persetujuan + kirim.
 * Tiga keadaan NFR-01: tombol Kirim berputar saat diproses, modal saat berhasil,
 * pesan merah saat gagal. Galat per kolom dari back-end ditaruh di bawah kolomnya.
 */
export function DaftarPage() {
  const navigate = useNavigate();
  const [langkah, setLangkah] = useState(1);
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
      setuju: false,
    },
  });

  const ktp = watch('ktp')?.[0];
  const nik = hanyaAngka(watch('nik'));

  const lanjut = async () => {
    if (await trigger(KOLOM_LANGKAH_1)) setLangkah(2);
  };

  // Pratinjau foto di tab baru; URL sementara dilepas setelah 1 menit.
  const pratinjau = () => {
    const url = URL.createObjectURL(ktp);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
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
    data.append('setuju', 'true');
    data.append('ktp', nilai.ktp[0]);
    try {
      setHasil(await daftar(data));
    } catch (err) {
      err.details.forEach((d) => setError(d.field, { message: d.message }));
      if (err.details.some((d) => KOLOM_LANGKAH_1.includes(d.field))) setLangkah(1);
      setGalat(err.message);
    }
  };

  return (
    <main className="min-h-dvh bg-muted p-4 md:grid md:grid-cols-[420px_1fr] md:gap-6 md:p-6">
      {/* Panel hijau kiri (desktop): judul, tahapan, dan catatan keamanan KTP. */}
      <aside className="hidden flex-col gap-10 rounded-3xl bg-secondary p-10 text-white md:flex">
        <Merek subjudul="Portal Anggota" />
        <div>
          <h1 className="text-4xl font-bold">Daftar Anggota Baru</h1>
          <p className="mt-4 text-sm text-white/80">
            Isi data sesuai KTP. Pengurus akan memverifikasi sebelum akun Anda aktif.
          </p>
        </div>
        <ol>
          {TAHAP.map(([judul, ket], i) => {
            const selesai = langkah === 2 && i < 2;
            const aktif = langkah === 1 ? i < 2 : i >= 2;
            return (
              <li key={judul} className="relative flex gap-4 pb-6 last:pb-0">
                {i < TAHAP.length - 1 && (
                  <span className="absolute top-8 left-3.75 h-[calc(100%-32px)] w-0.5 bg-white/15" />
                )}
                <span
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-bold',
                    selesai && 'bg-primary text-secondary',
                    aktif && 'bg-white/20 text-white',
                    !aktif && !selesai && 'bg-white/10 text-white/50',
                  )}
                >
                  {selesai ? <Check className="size-4" aria-hidden /> : i + 1}
                </span>
                <span className={cn(!aktif && !selesai && 'opacity-50')}>
                  <span className="block font-semibold">{judul}</span>
                  <span className="text-xs text-white/70">{ket}</span>
                </span>
              </li>
            );
          })}
        </ol>
        <p className="mt-auto flex gap-3 rounded-xl bg-white/10 p-4 text-sm text-white/90">
          <Lock className="size-4 shrink-0 text-primary" aria-hidden />
          Foto KTP disimpan dengan aman dan hanya dilihat Pengurus untuk verifikasi.
        </p>
      </aside>

      <section className="flex items-center justify-center py-6">
        <form onSubmit={handleSubmit(kirim)} noValidate className="w-full max-w-120 space-y-5">
          <div className="space-y-3 rounded-2xl bg-secondary p-5 text-white md:hidden">
            <Merek subjudul="Portal Anggota" />
            <p className="text-sm text-white/80">
              Daftar Anggota Baru · langkah {langkah} dari 2. Pengurus memverifikasi sebelum akun
              Anda aktif.
            </p>
          </div>

          {galat && <Alert variant="error">{galat}</Alert>}

          {/* Langkah 1 tetap terpasang (hanya disembunyikan) supaya berkas KTP tidak hilang. */}
          <div className={cn('space-y-5', langkah !== 1 && 'hidden')}>
            <JudulBagian nomor="1">Data diri</JudulBagian>
            <Kolom id="nama_sesuai_ktp" label="Nama sesuai KTP" galat={errors.nama_sesuai_ktp}>
              <Input
                id="nama_sesuai_ktp"
                ikon={User}
                autoComplete="name"
                placeholder="Dewi Anggraini"
                invalid={!!errors.nama_sesuai_ktp}
                {...register('nama_sesuai_ktp', ATURAN.nama_sesuai_ktp)}
              />
            </Kolom>
            <Kolom id="nik" label="NIK" galat={errors.nik} petunjuk="16 digit sesuai KTP">
              <Input
                id="nik"
                ikon={IdCard}
                akhir={
                  nik.length === 16 && /^\d+$/.test(nik) ? (
                    <CircleCheck className="size-4 text-success" aria-label="NIK 16 digit" />
                  ) : null
                }
                inputMode="numeric"
                placeholder="3201 0412 8803 0007"
                invalid={!!errors.nik}
                {...register('nik', ATURAN.nik)}
              />
            </Kolom>
            <div className="grid gap-5 sm:grid-cols-2">
              <Kolom id="alamat" label="Alamat" galat={errors.alamat}>
                <Input
                  id="alamat"
                  ikon={MapPin}
                  autoComplete="street-address"
                  placeholder="Jl. Melati No. 8, Mejayan"
                  invalid={!!errors.alamat}
                  {...register('alamat', ATURAN.alamat)}
                />
              </Kolom>
              <Kolom id="nomor_telepon" label="Nomor HP" galat={errors.nomor_telepon}>
                <Input
                  id="nomor_telepon"
                  ikon={Phone}
                  type="tel"
                  autoComplete="tel"
                  placeholder="0812 3456 7890"
                  invalid={!!errors.nomor_telepon}
                  {...register('nomor_telepon', ATURAN.nomor_telepon)}
                />
              </Kolom>
            </div>

            <JudulBagian nomor="2">Unggah foto KTP</JudulBagian>
            <div className="space-y-1.5">
              <div
                className={cn(
                  'flex items-center gap-4 rounded-xl border-2 border-dashed border-success/50 bg-background p-4',
                  errors.ktp && 'border-destructive',
                )}
              >
                <span className="flex h-16 w-24 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-600">
                  <IdCard className="size-6" aria-hidden />
                </span>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="text-sm">
                    <p className="truncate font-semibold">{ktp ? ktp.name : 'Foto KTP'}</p>
                    <p className="text-xs text-muted-foreground">
                      {ktp
                        ? `${(ktp.size / 1024 / 1024).toLocaleString('id-ID', {
                            maximumFractionDigits: 1,
                          })} MB · ${ktp.type === 'image/png' ? 'PNG' : 'JPG'}`
                        : 'JPG/PNG, maks. 2 MB'}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <input
                      id="ktp"
                      type="file"
                      accept="image/jpeg,image/png"
                      className="peer sr-only"
                      {...register('ktp', ATURAN.ktp)}
                    />
                    <label
                      htmlFor="ktp"
                      className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border px-4 text-sm font-semibold hover:bg-muted peer-focus-visible:ring-2 peer-focus-visible:ring-ring"
                    >
                      <Upload className="size-4" aria-hidden />
                      {ktp ? 'Ganti foto' : 'Pilih foto'}
                    </label>
                    {ktp && (
                      <button
                        type="button"
                        onClick={pratinjau}
                        className="inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 text-sm font-semibold hover:bg-muted"
                      >
                        <IdCard className="size-4" aria-hidden />
                        Pratinjau
                      </button>
                    )}
                  </div>
                </div>
              </div>
              {errors.ktp && <p className="text-sm text-destructive">{errors.ktp.message}</p>}
            </div>
            <p className="flex gap-2 rounded-xl bg-blue-50 p-3 text-xs text-foreground">
              <Info className="size-4 shrink-0 text-blue-600" aria-hidden />
              Pastikan seluruh sisi KTP terlihat, tidak buram, dan tidak terpotong. Jangan unggah
              selfie.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Button type="button" variant="ghost" onClick={() => navigate('/masuk')}>
                Kembali ke login
              </Button>
              <Button type="button" className="rounded-full" onClick={lanjut}>
                Lanjut
              </Button>
            </div>
          </div>

          <div className={cn('space-y-5', langkah !== 2 && 'hidden')}>
            <JudulBagian nomor="3">Buat akun</JudulBagian>
            <Kolom id="username" label="Nama pengguna" galat={errors.username}>
              <Input
                id="username"
                ikon={User}
                autoComplete="username"
                placeholder="dewi.anggraini"
                invalid={!!errors.username}
                {...register('username', ATURAN.username)}
              />
            </Kolom>
            <div className="grid gap-5 sm:grid-cols-2">
              <Kolom id="password" label="Kata sandi" galat={errors.password}>
                <Input
                  id="password"
                  ikon={Lock}
                  type="password"
                  autoComplete="new-password"
                  invalid={!!errors.password}
                  {...register('password', ATURAN.password)}
                />
              </Kolom>
              <Kolom id="ulangi_password" label="Ulangi kata sandi" galat={errors.ulangi_password}>
                <Input
                  id="ulangi_password"
                  ikon={Lock}
                  type="password"
                  autoComplete="new-password"
                  invalid={!!errors.ulangi_password}
                  {...register('ulangi_password', ATURAN.ulangi_password)}
                />
              </Kolom>
            </div>

            <JudulBagian nomor="4">Setuju &amp; kirim</JudulBagian>
            {/* Ringkasan data langkah 1; NIK disamarkan seperti di desain. */}
            <dl className="space-y-2 rounded-xl border border-border bg-background p-4 text-sm">
              {[
                ['Nama sesuai KTP', watch('nama_sesuai_ktp')],
                ['NIK', nik.length === 16 ? `${nik.slice(0, 4)} •••• •••• ${nik.slice(12)}` : '-'],
                ['Alamat', watch('alamat')],
                ['Nomor HP', watch('nomor_telepon')],
                ['Foto KTP', ktp ? `${ktp.name} ✓` : '-'],
                ['Nama pengguna', watch('username') || '-'],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="truncate text-right font-medium">{v}</dd>
                </div>
              ))}
            </dl>
            <div className="space-y-1.5">
              <label className="flex min-h-11 items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-0.5 size-5 shrink-0 accent-success"
                  aria-invalid={!!errors.setuju || undefined}
                  {...register('setuju', ATURAN.setuju)}
                />
                Saya setuju data diri (nama, NIK, foto KTP, alamat, nomor HP) digunakan hanya untuk
                keanggotaan KSP Cempaka dan disimpan dengan aman.
              </label>
              {errors.setuju && <p className="text-sm text-destructive">{errors.setuju.message}</p>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Button type="button" variant="ghost" onClick={() => setLangkah(1)}>
                Kembali
              </Button>
              <Button type="submit" className="rounded-full" loading={isSubmitting}>
                {isSubmitting ? 'Mengirim…' : 'Kirim Pendaftaran'}
              </Button>
            </div>
          </div>

          <p className="text-center text-sm text-muted-foreground">
            Sudah punya akun?{' '}
            <Link to="/masuk" className="font-semibold text-secondary hover:underline">
              Masuk
            </Link>
          </p>
        </form>
      </section>

      {/* Figma "A Modal — Pendaftaran Terkirim". */}
      {hasil && (
        // Tutup (✕) juga ke halaman masuk: formulir sudah terkirim, tidak untuk diisi ulang.
        <Modal judul="Pendaftaran terkirim" ikon={UserPlus} onTutup={() => navigate('/masuk')}>
          <p className="mt-2 text-sm text-muted-foreground">
            Pengurus akan memverifikasi data dan foto KTP Anda. Anda bisa masuk untuk melihat
            status.
          </p>
          <dl className="mt-4 space-y-2 rounded-xl bg-muted p-4 text-left text-sm">
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Nomor pendaftaran</dt>
              <dd className="font-heading font-bold text-success">{hasil.kode}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted-foreground">Status</dt>
              <dd className="font-semibold text-warning">Menunggu verifikasi</dd>
            </div>
          </dl>
          <Button className="mt-5 w-full rounded-full" autoFocus onClick={() => navigate('/masuk')}>
            Lihat status
          </Button>
        </Modal>
      )}
    </main>
  );
}
