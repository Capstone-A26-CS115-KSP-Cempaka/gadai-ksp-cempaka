import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { CircleAlert, Eye, EyeOff, Lock, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert } from '@/components/ui/alert';
import { InfoLipat } from '@/components/ui/info-lipat';
import { KembaliKeLanding } from '@/components/layout/KembaliKeLanding';
import logo from '@/assets/logo-ksp-cempaka.png';
import gambarLogin from '@/assets/ilustrasi/login.webp';
import { useAuth } from './AuthContext';
import { berandaPeran } from '@/routes/paths';

/**
 * Halaman masuk untuk semua peran. Tampilan mengikuti Figma "SA-00 Login".
 * Setelah berhasil, pengguna diarahkan ke beranda sesuai perannya.
 */
// Kolom isian Figma SA-00: tinggi 44, sudut 12, fokus = garis hijau 1,5 px.
const kelasIsian =
  'h-11 rounded-xl border-[#e4e7ec] bg-white text-sm focus-visible:border-[1.5px] focus-visible:border-[#059638] focus-visible:ring-0';

const TEKS_INFO =
  'Belum diverifikasi? Anda tetap bisa masuk untuk melihat status pendaftaran. Lupa kata sandi? Minta reset ke Pengurus di kantor.';

/** Logo dalam pil putih di atas ilustrasi; sekaligus tautan kembali ke landing. */
function PilMerek() {
  return (
    <Link
      to="/"
      aria-label="KSP Cempaka, kembali ke beranda"
      className="flex w-fit items-center gap-3.5 rounded-full bg-white/92 py-1.5 pr-5 pl-1.5 max-sm:py-2.5 max-sm:pl-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-white p-1.5 max-sm:size-12.5 max-sm:p-1">
        <img src={logo} alt="" className="size-full object-contain" />
      </span>
      <span>
        <span className="block font-heading text-xl leading-7 font-bold tracking-[-0.2px] text-[#101828] max-sm:text-lg max-sm:leading-6 max-sm:tracking-normal">
          KSP Cempaka
        </span>
        <span className="block text-sm font-medium text-[#0b5d2a]">Charta Sejahtera</span>
      </span>
    </Link>
  );
}

export function LoginPage() {
  const { sesi, login } = useAuth();
  const navigate = useNavigate();
  const [galat, setGalat] = useState(null);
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
    <main className="min-h-dvh bg-[#f5f7f6] p-4 md:flex md:h-dvh md:gap-6 md:p-6">
      {/* Panel kiri Figma SA-00 (648 x 784): ilustrasi 3D kantor koperasi, logo, kalimat utama. */}
      {/* Lebar ikut tinggi layar (rasio Figma 0,826) supaya ilustrasi tampil utuh seperti Figma. */}
      <section className="relative isolate hidden w-full max-w-[calc((100dvh-3rem)*0.826)] min-w-0 shrink flex-col justify-between gap-10 overflow-hidden rounded-4xl px-[clamp(32px,5.8dvh,48px)] pt-[clamp(32px,5.8dvh,48px)] pb-[clamp(24px,4.8dvh,40px)] md:flex">
        <img src={gambarLogin} alt="" className="absolute inset-0 -z-10 size-full object-cover" />
        <PilMerek />
        <div className="space-y-2.5 text-[#101828]">
          <h2 className="font-heading text-[clamp(26px,4.1dvh,34px)] leading-[1.41] font-bold tracking-[-1.2px]">
            Pencatatan gadai yang cepat, akurat, dan transparan.
          </h2>
          <p className="text-[clamp(14px,1.95dvh,16px)] leading-normal opacity-75">
            Satu tempat untuk mencatat transaksi, memantau jatuh tempo, dan melayani anggota
            koperasi.
          </p>
        </div>
      </section>

      <div className="flex min-h-full flex-1 flex-col items-center justify-center py-6 max-sm:justify-start max-sm:pt-0 md:min-w-90">
        <div className="mb-4 w-full max-w-100 max-sm:hidden">
          <KembaliKeLanding />
        </div>
        <div className="relative isolate mb-8 h-40 w-full max-w-100 overflow-hidden rounded-3xl p-4 max-sm:mb-4 max-sm:h-57.5 max-sm:rounded-4xl max-sm:py-5 md:hidden">
          <img
            src={gambarLogin}
            alt=""
            className="absolute inset-0 -z-10 size-full object-cover object-[center_35%]"
          />
          <PilMerek />
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="w-full max-w-100 space-y-5" noValidate>
          <div className="space-y-1.5">
            <h1 className="font-heading text-[32px] leading-10 font-bold tracking-[-0.8px] text-[#101828] max-sm:text-[26px] max-sm:leading-8 max-sm:tracking-normal">
              Masuk
            </h1>
            <p className="text-sm text-[#667085]">
              Gunakan akun yang diberikan koperasi. Halaman akan menyesuaikan peran Anda.
            </p>
          </div>

          {galat && <Alert variant="error">{galat}</Alert>}

          <div className="space-y-1.5">
            <Label htmlFor="username" className="text-sm font-semibold text-[#101828]">
              Nama pengguna
            </Label>
            <Input
              id="username"
              ikon={User}
              className={kelasIsian}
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
            <Label htmlFor="password" className="text-sm font-semibold text-[#101828]">
              Kata sandi
            </Label>
            <Input
              id="password"
              ikon={Lock}
              className={kelasIsian}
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

          <Button
            type="submit"
            className="h-11 w-full rounded-full bg-[#b6f24a] px-6 text-[#0e2a1a]"
            loading={isSubmitting}
          >
            {isSubmitting ? 'Memproses…' : 'Masuk'}
          </Button>

          <p className="flex items-center gap-2.5 rounded-xl bg-[#e7f6ec] px-3.5 py-3 text-xs font-medium text-[#101828] max-sm:hidden">
            <CircleAlert className="size-4.5 shrink-0 fill-[#059638] text-white" aria-hidden />
            {TEKS_INFO}
          </p>
          <InfoLipat>{TEKS_INFO}</InfoLipat>

          <p className="text-center text-sm text-[#667085] max-sm:flex max-sm:justify-between max-sm:gap-2">
            Belum jadi anggota?{' '}
            <Link to="/daftar" className="font-semibold text-[#0b5d2a] hover:underline">
              Daftar dengan KTP
            </Link>
          </p>
        </form>
      </div>
    </main>
  );
}
