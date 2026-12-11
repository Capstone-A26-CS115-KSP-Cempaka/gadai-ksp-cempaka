import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { CircleAlert, Eye, EyeOff, Lock, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert } from '@/components/ui/alert';
import { Modal } from '@/components/ui/modal';
import { KembaliKeLanding } from '@/components/layout/KembaliKeLanding';
import { Merek } from '@/components/layout/Merek';
import gambarLogin from '@/assets/ilustrasi/login.webp';
import { ALAMAT_KANTOR, JAM_KANTOR } from '@/lib/kantor';
import { useAuth } from './AuthContext';
import { berandaPeran } from '@/routes/paths';

/**
 * Halaman masuk untuk semua peran. Tampilan mengikuti Figma "A01 Login — Anggota".
 * Setelah berhasil, pengguna diarahkan ke beranda sesuai perannya.
 */
/** Logo dalam pil putih di atas ilustrasi. */
function PilMerek() {
  return (
    <div className="w-fit rounded-full bg-white/90 py-1.5 pr-5 pl-1.5">
      <Merek subjudul="Charta Sejahtera" terang />
    </div>
  );
}

export function LoginPage() {
  const { sesi, login } = useAuth();
  const navigate = useNavigate();
  const [galat, setGalat] = useState(null);
  const [lupa, setLupa] = useState(false);
  const [lihatSandi, setLihatSandi] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ defaultValues: { username: '', password: '' } });

  if (sesi) return <Navigate to={berandaPeran(sesi.peran)} replace />;

  const onSubmit = async (nilai) => {
    setGalat(null);
    try {
      const data = await login(nilai);
      navigate(berandaPeran(data.peran), { replace: true });
    } catch (err) {
      setGalat(err.message);
    }
  };

  return (
    <main className="min-h-dvh bg-muted p-4 md:flex md:gap-6 md:p-6">
      {/* Panel kiri Figma SA-00: ilustrasi 3D kantor koperasi, logo, dan kalimat utama. */}
      {/* Lebar panel mengikuti tinggi layar (rasio Figma ±0,85) supaya ilustrasi tidak terpotong. */}
      <section className="relative isolate hidden w-full max-w-[calc((100dvh-3rem)*0.85)] min-w-0 shrink flex-col justify-between overflow-hidden rounded-[32px] px-12 pt-12 pb-10 md:flex">
        <img
          src={gambarLogin}
          alt=""
          className="absolute inset-0 -z-20 size-full object-cover object-bottom"
        />
        {/* Pudar ke warna alas gambar supaya teks tetap terbaca di layar yang sangat lebar. */}
        <div
          aria-hidden
          className="absolute inset-x-0 bottom-0 -z-10 h-1/4 bg-linear-to-t from-[#f3ebd6] via-[#f3ebd6]/70 to-transparent"
        />
        <PilMerek />
        <div>
          <h2 className="max-w-[36rem] text-[clamp(26px,4.1dvh,34px)] leading-[1.41] font-bold tracking-[-1.2px] text-[#101828]">
            Pencatatan gadai yang cepat, akurat, dan transparan.
          </h2>
          <p className="mt-2.5 max-w-[36rem] text-[#101828]/75">
            Satu tempat untuk mencatat transaksi, memantau jatuh tempo, dan melayani anggota
            koperasi.
          </p>
        </div>
      </section>

      <div className="flex min-h-full flex-1 flex-col items-center justify-center py-6 md:min-w-90">
        <div className="mb-4 w-full max-w-100">
          <KembaliKeLanding />
        </div>
        <div className="relative isolate mb-8 h-40 w-full max-w-100 overflow-hidden rounded-3xl p-4 md:hidden">
          <img
            src={gambarLogin}
            alt=""
            className="absolute inset-0 -z-10 size-full object-cover object-[center_35%]"
          />
          <PilMerek />
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="w-full max-w-100 space-y-4" noValidate>
          <div>
            <h1 className="text-3xl font-bold">Masuk</h1>
            <p className="mt-1.5 text-sm text-muted-foreground">
              Gunakan akun yang diberikan koperasi. Halaman akan menyesuaikan peran Anda.
            </p>
          </div>

          {galat && <Alert variant="error">{galat}</Alert>}

          <div className="space-y-1.5">
            <Label htmlFor="username">Nama pengguna</Label>
            <Input
              id="username"
              ikon={User}
              autoComplete="username"
              placeholder="budi.santoso"
              invalid={!!errors.username}
              {...register('username', { required: 'Nama pengguna wajib diisi.' })}
            />
            {errors.username && (
              <p className="text-sm text-destructive">{errors.username.message}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">Kata sandi</Label>
            <Input
              id="password"
              ikon={Lock}
              type={lihatSandi ? 'text' : 'password'}
              akhir={
                <button
                  type="button"
                  onClick={() => setLihatSandi((v) => !v)}
                  aria-label={lihatSandi ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  aria-pressed={lihatSandi}
                  className="-mr-2 flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {/* Ikon menunjukkan keadaan sekarang: mata terbuka = sandi terlihat. */}
                  {lihatSandi ? (
                    <Eye className="size-4" aria-hidden />
                  ) : (
                    <EyeOff className="size-4" aria-hidden />
                  )}
                </button>
              }
              autoComplete="current-password"
              invalid={!!errors.password}
              {...register('password', { required: 'Kata sandi wajib diisi.' })}
            />
            {errors.password && (
              <p className="text-sm text-destructive">{errors.password.message}</p>
            )}
          </div>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setLupa(true)}
              className="min-h-11 text-sm font-semibold text-success hover:underline"
            >
              Lupa kata sandi?
            </button>
          </div>

          <Button type="submit" className="w-full rounded-full" loading={isSubmitting}>
            {isSubmitting ? 'Memproses…' : 'Masuk'}
          </Button>

          <p className="flex gap-2 rounded-xl bg-success/10 p-3 text-xs text-foreground">
            <CircleAlert className="size-4 shrink-0 text-success" aria-hidden />
            Belum diverifikasi? Anda tetap bisa masuk untuk melihat status pendaftaran. Lupa kata
            sandi? Minta reset ke Pengurus di kantor.
          </p>

          <p className="text-center text-sm text-muted-foreground">
            Belum jadi anggota?{' '}
            <Link to="/daftar" className="font-semibold text-[#0b5d2a] hover:underline">
              Daftar dengan KTP
            </Link>
          </p>
        </form>
      </div>

      {/* Figma "A Modal — Lupa Kata Sandi": reset hanya lewat Pengurus. */}
      {lupa && (
        <Modal judul="Lupa kata sandi?" ikon={Lock} onTutup={() => setLupa(false)}>
          <p className="mt-2 text-sm text-muted-foreground">
            Demi keamanan, kata sandi hanya bisa direset oleh Pengurus. Datang ke kantor membawa KTP
            asli.
          </p>
          <dl className="mt-4 space-y-2 rounded-xl bg-muted p-4 text-left text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-muted-foreground">Alamat</dt>
              <dd className="text-right font-semibold">{ALAMAT_KANTOR}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="shrink-0 text-muted-foreground">Jam layanan</dt>
              <dd className="text-right font-semibold">{JAM_KANTOR}</dd>
            </div>
          </dl>
          <Button className="mt-5 w-full rounded-full" autoFocus onClick={() => setLupa(false)}>
            Mengerti
          </Button>
        </Modal>
      )}
    </main>
  );
}
