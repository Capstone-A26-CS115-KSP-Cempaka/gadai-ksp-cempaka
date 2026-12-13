import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  Check,
  ChevronRight,
  FileText,
  Gem,
  Menu,
  MessageSquareText,
  Motorbike,
  Plus,
  Sparkle,
  Wallet,
  X,
} from 'lucide-react';
import { ambilProfil } from '@/api/auth';
import { ambilKetentuan } from '@/api/katalog';
import { ChipProfil } from '@/components/layout/ChipProfil';
import { IkonGaris, srcIlustrasi } from '@/features/anggota/Ilustrasi';
import { useAuth } from '@/features/auth/AuthContext';
import { berandaPeran } from '@/routes/paths';
import { ALAMAT_KANTOR, JAM_KANTOR, TELEPON_KANTOR } from '@/lib/kantor';
import { cn } from '@/lib/utils';
import { Onboarding } from './Onboarding';
import { perluOnboarding } from './sesiOnboarding';
import { Cahaya, Hitung, Muncul, TeksGulir } from './Muncul';
import { kurangiGerak, useProgresGulir } from './animasi';
import logo from '@/assets/logo-ksp-cempaka.png';
import heroOrang from '@/assets/landing/hero-orang.webp';
import ctaOrang from '@/assets/landing/cta-orang.webp';
import fotoKantor from '@/assets/landing/foto-kantor.webp';
import pengingat from '@/assets/landing/pengingat.png';
import langkah1 from '@/assets/landing/langkah-1.png';
import langkah2 from '@/assets/landing/langkah-2.png';
import langkah3 from '@/assets/landing/langkah-3.png';
import langkah4 from '@/assets/landing/langkah-4.png';

/**
 * Landing page publik (Figma "L01 Landing Page — Web"). Penanggung jawab: Hafizh.
 * Angka ketentuan dari GET /katalog/ketentuan (publik); alamat & jam dari lib/kantor.
 * Navbar menempel; pill highlight bergeser ke bagian yang sedang terlihat.
 */

const MENU = [
  ['beranda', 'Beranda'],
  ['barang', 'Barang'],
  ['layanan', 'Layanan'],
  ['cara-kerja', 'Cara Kerja'],
  ['kontak', 'Kontak'],
];

/** Ikon garis tiap barang dari Figma "Grid Barang" (viewBox 20×20). */
const BARANG = [
  [
    'Laptop',
    [
      'M4.17 3.33h11.66c.92 0 1.67.75 1.67 1.67v6.67c0 .92-.75 1.66-1.67 1.66H4.17c-.92 0-1.67-.74-1.67-1.66V5c0-.92.75-1.67 1.67-1.67Z',
      'M1.67 16.67h16.66',
    ],
  ],
  [
    'Smartphone',
    [
      'M7.5 1.67h5c.92 0 1.67.74 1.67 1.66v13.34c0 .92-.75 1.66-1.67 1.66h-5c-.92 0-1.67-.74-1.67-1.66V3.33c0-.92.75-1.66 1.67-1.66Z',
      'M9.17 15h1.66',
    ],
  ],
  [
    'Motor',
    [
      'M6.67 14.17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
      'M18.33 14.17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
      'M6.67 14.17h6.66L15 9.17h-4.17L9.17 6.67h-2.5m5-2.5h2.5',
    ],
  ],
  [
    'Sepeda',
    [
      'M7.5 14.17a2.92 2.92 0 1 1-5.83 0 2.92 2.92 0 0 1 5.83 0Z',
      'M18.33 14.17a2.92 2.92 0 1 1-5.83 0 2.92 2.92 0 0 1 5.83 0Z',
      'M15.42 14.17 12.5 7.5h-5l-2.92 6.67M7.5 7.5l2.5 6.67m.83-10h2.5',
    ],
  ],
  ['Perhiasan Emas', ['M5 2.5h10l3.33 5L10 17.5 1.67 7.5 5 2.5Z', 'M1.67 7.5h16.66']],
  [
    'Kulkas',
    [
      'M5.83 1.67h8.34c.92 0 1.66.74 1.66 1.66v13.34c0 .92-.74 1.66-1.66 1.66H5.83c-.92 0-1.66-.74-1.66-1.66V3.33c0-.92.74-1.66 1.66-1.66Z',
      'M4.17 8.33h11.66M6.67 4.17v1.66m0 5v2.5',
    ],
  ],
  [
    'Kompor Gas',
    [
      'M4.17 10h11.66c.92 0 1.67.75 1.67 1.67v4.16c0 .92-.75 1.67-1.67 1.67H4.17c-.92 0-1.67-.75-1.67-1.67v-4.16c0-.92.75-1.67 1.67-1.67Z',
      'M6.67 10V8.33m6.66 1.67V8.33M5.83 4.17c.84.83.84 1.66 0 2.5M10 3.33c.83 1.25.83 2.5 0 3.75m4.17-2.91c.83.83.83 1.66 0 2.5',
    ],
  ],
  [
    'Kipas / AC',
    [
      'M11.25 8.33a1.25 1.25 0 1 1-2.5 0 1.25 1.25 0 0 1 2.5 0Z',
      'M10 7.08c0-2.91 1.67-4.58 3.33-3.75 1.67.84 0 3.75-2.25 4.34M11.08 9c2.5 1.42 3.34 3.58 2 4.5-1.33.92-3.25-1.17-3.66-3.5M8.83 8.75C6.33 10 4 9.58 4 7.92s3-2.09 5.08-.75M10 9.58v7.92m-3.33 0h6.66',
    ],
  ],
  [
    'Rice Cooker',
    [
      'M3.33 9.17h13.34v5a3.33 3.33 0 0 1-3.34 3.33H6.67a3.33 3.33 0 0 1-3.34-3.33v-5Z',
      'M3.33 9.17c0-.89.7-1.74 1.96-2.36A10.6 10.6 0 0 1 10 5.83c1.77 0 3.46.35 4.71.98 1.26.62 1.96 1.47 1.96 2.36M10 4.17V2.5m-1.67 10h3.34',
    ],
  ],
];
/** Contoh perkiraan pinjaman di kartu "Biaya Jelas" (batas atas, dibulatkan jadi 4,2 juta). */
const CONTOH_MAKS = 4_160_000;

const CEK = '/anggota/ajukan/cek';
const TAHUN = new Date().getFullYear();
/** Angka dari server, "–" bila belum/gagal dimuat (tidak menebak nilai). */
const angka = (k, kunci) => (k?.[kunci] != null ? String(k[kunci]).replace('.', ',') : '–');

function gulirKe(id) {
  document.getElementById(id)?.scrollIntoView({ behavior: kurangiGerak() ? 'auto' : 'smooth' });
  window.history.replaceState(null, '', `#${id}`);
}

/** Cincin putus-putus yang garisnya berjalan; elemennya tidak diputar, jadi tidak melebar keluar layar. */
function Cincin({ className }) {
  return (
    <svg aria-hidden viewBox="0 0 100 100" className={cn('aspect-square', className)}>
      <circle
        cx="50"
        cy="50"
        r="49.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.35"
        strokeDasharray="1.6 1.6"
        className="animate-cincin motion-reduce:animate-none"
      />
    </svg>
  );
}

/** Bintang bergerigi lime di depan judul hero (Figma "Sparkle"). */
function Matahari({ className }) {
  const titik = Array.from({ length: 24 }, (_, i) => {
    const sudut = (i * Math.PI) / 12;
    const jari = i % 2 ? 20 : 50;
    return `${50 + jari * Math.sin(sudut)},${50 - jari * Math.cos(sudut)}`;
  }).join(' ');
  return (
    <svg aria-hidden viewBox="0 0 100 100" className={className}>
      <polygon points={titik} fill="#99ff00" />
    </svg>
  );
}

/** Tiga garis aksen setelah "Tanpa Ribet" (Figma "Accent Lines"). */
function GarisAksen({ className }) {
  return (
    <svg aria-hidden viewBox="0 0 36 44" fill="none" className={className}>
      <path
        d="M30 6 6 14M32 22H8M30 38 6 30"
        stroke="#059638"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function Sorot({ children, gelap = false }) {
  return (
    <span
      className={cn(
        'inline-block rounded-xl px-2.5',
        gelap ? 'bg-[#99ff00] text-secondary' : 'bg-primary text-secondary',
      )}
    >
      {children}
    </span>
  );
}

function KartuMelayang({ ikon: Ikon, judul, sub, jeda = 0, className, warnaIkon }) {
  return (
    <div
      style={{ animationDelay: `${jeda}ms` }}
      className={cn(
        'flex animate-melayang items-center gap-3 rounded-2xl bg-white px-4 py-3 shadow-[0_12px_32px_rgba(14,42,26,0.12)] motion-reduce:animate-none',
        className,
      )}
    >
      <span
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-full',
          warnaIkon ?? 'bg-[#e7f6ec] text-secondary',
        )}
      >
        <Ikon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 text-left">
        <span className="block text-sm font-semibold text-foreground">{judul}</span>
        <span className="block text-xs text-muted-foreground">{sub}</span>
      </span>
    </div>
  );
}

/** Kartu ringkasan & baris tugas di tiruan layar HP (Figma "MSA-10 Beranda (mockup)"). */
const RINGKASAN_HP = [
  ['spot-brankas', 'Gadai aktif', '2', 'di gudang koperasi', 'text-[#0b5d2a]'],
  ['spot-kantong-uang', 'Total sisa pokok', 'Rp 12,9 jt', 'dari 2 gadai'],
  ['spot-kalender', 'Jatuh tempo terdekat', '15 Des 2026', '4 hari lagi', 'text-warning'],
  ['spot-dompet', 'Bunga bulan ini', 'Rp 258.000', 'tunai atau transfer'],
];
const TUGAS_HP = [
  [
    Motorbike,
    'Bawa motor, BPKB & KTP ke kantor',
    'Diterima · bawa ke kantor sebelum 17 Des 2026',
    'Lihat',
  ],
  [Wallet, 'Bayar bunga Gelang emas 4 gr', 'Rp 68.000 · jatuh tempo 15 Des 2026', 'Bayar'],
];
const GADAI_HP = [
  [
    'Gelang emas 4 gr',
    'Bayar Rp 68.000 · jatuh tempo 15 Des',
    'Jatuh tempo dekat',
    'bg-[#fef4e2] text-warning',
  ],
  [
    'Gelang emas 10 gr',
    'Bayar Rp 190.000 · jatuh tempo 3 Jan',
    'Lancar',
    'bg-[#e7f6ec] text-success',
  ],
];

/**
 * Tiruan layar Beranda anggota (Figma "MSA-10 Beranda (mockup)") di HP foto hero. Digambar di
 * kanvas tetap 390 px lalu diperkecil mengikuti lebar layar foto, jadi tetap tajam. Angkanya contoh.
 */
function LayarHp() {
  const ref = useRef(null);
  const [skala, setSkala] = useState(0);
  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setSkala(e.contentRect.width / 390));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} className="size-full">
      <div
        style={{ transform: `scale(${skala})` }}
        className="w-97.5 origin-top-left bg-muted font-sans text-foreground"
      >
        <div className="flex h-16 items-center gap-2.5 border-b border-border bg-white pr-3 pl-4">
          <span className="flex size-9 items-center justify-center rounded-full bg-muted">
            <img src={logo} alt="" className="size-7 object-contain" />
          </span>
          <span className="flex-1">
            <span className="block text-sm leading-5 font-semibold">KSP Cempaka</span>
            <span className="block text-xs leading-4 font-medium text-[#0b5d2a]">
              Portal Anggota
            </span>
          </span>
          <span className="relative flex size-10 items-center justify-center rounded-full border border-border">
            <Bell className="size-4.5" />
            <span className="absolute top-2 right-2.5 size-2 rounded-full bg-destructive" />
          </span>
          <span className="flex size-10 items-center justify-center rounded-full bg-secondary">
            <Menu className="size-4.5 text-white" />
          </span>
        </div>
        <div className="flex flex-col gap-4 px-4 pt-5 pb-7">
          <div className="space-y-0.5">
            <p className="font-heading text-[22px] leading-7 font-bold">Halo, Budi</p>
            <p className="text-sm text-muted-foreground">Jumat, 11 Desember 2026</p>
          </div>
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-2 gap-3">
              {RINGKASAN_HP.map(([spot, label, nilai, sub, warna], i) => (
                <div
                  key={label}
                  className={cn(
                    'flex h-38.5 flex-col gap-2 rounded-3xl p-3.5',
                    i ? 'bg-white' : 'border-[1.5px] border-primary bg-[#f2ffe0]',
                  )}
                >
                  <img src={srcIlustrasi(spot)} alt="" className="size-10 rounded-xl" />
                  <span className="space-y-1">
                    <span
                      className={cn(
                        'block text-xs leading-4 font-medium',
                        i ? 'text-muted-foreground' : 'text-foreground',
                      )}
                    >
                      {label}
                    </span>
                    <span className={cn('block font-heading text-lg leading-6 font-bold', warna)}>
                      {nilai}
                    </span>
                    <span className="block text-[11px] leading-3.5 font-medium text-muted-foreground">
                      {sub}
                    </span>
                  </span>
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-2.5 rounded-3xl bg-white p-5">
              <p className="font-heading text-base leading-5.5 font-bold">Aksi cepat</p>
              {['Ajukan gadai', 'Lihat Gadai Saya', 'Cek barang & estimasi', 'Tanya asisten'].map(
                (t, i) => (
                  <span
                    key={t}
                    className={cn(
                      'flex h-12 items-center justify-center gap-2 rounded-full text-sm font-semibold',
                      i ? 'bg-muted' : 'bg-primary',
                    )}
                  >
                    {!i && <Plus className="size-4" />}
                    {t}
                  </span>
                ),
              )}
              <span className="flex items-center gap-2 rounded-[14px] bg-[#e8f0fe] px-3 py-2.5 text-sm font-semibold">
                <Bell className="size-4 text-[#2563eb]" />
                <span className="flex-1">2 notifikasi baru</span>
                <ChevronRight className="size-3.5" />
              </span>
            </div>
            <div className="flex flex-col gap-2.5 rounded-3xl bg-white p-5">
              <p className="font-heading text-base leading-5.5 font-bold">
                Yang perlu Anda lakukan
              </p>
              {TUGAS_HP.map(([ikon, judul, sub, aksi]) => (
                <div key={judul} className="flex flex-col gap-3 rounded-2xl bg-muted px-3.5 py-3">
                  <IkonGaris ikon={ikon} className="bg-transparent" />
                  <span className="space-y-0.5">
                    <span className="block text-sm leading-5 font-semibold">{judul}</span>
                    <span className="block text-xs leading-4 font-medium text-muted-foreground">
                      {sub}
                    </span>
                  </span>
                  <span className="flex h-9 w-24 items-center justify-center rounded-full bg-primary text-sm font-semibold">
                    {aksi}
                  </span>
                </div>
              ))}
              <p className="text-xs leading-4 font-semibold text-muted-foreground">GADAI AKTIF</p>
              {GADAI_HP.map(([nama, sub, tag, warna]) => (
                <div
                  key={nama}
                  className="flex items-center gap-4 rounded-2xl bg-muted px-3.5 py-2.5"
                >
                  <IkonGaris ikon={Gem} className="bg-transparent" />
                  <span className="min-w-0 flex-1 space-y-0.5">
                    <span className="block text-sm leading-5 font-semibold">{nama}</span>
                    <span className="block text-xs leading-4 font-medium text-muted-foreground">
                      {sub}
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-full py-1 pr-3 pl-2.5 text-xs leading-4 font-semibold',
                        warna,
                      )}
                    >
                      <span className="size-1.5 rounded-full bg-current" />
                      {tag}
                    </span>
                  </span>
                  <ChevronRight className="size-4 text-muted-foreground" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

const LABEL_PERAN = { anggota: 'Anggota', pengurus: 'Pengurus', pemilik: 'Pemilik' };

/** Chip profil untuk pengguna yang sudah login (pengganti tombol Daftar/Masuk). */
function useAkunMasuk() {
  const { sesi, logout } = useAuth();
  const [profil, setProfil] = useState(null);
  useEffect(() => {
    if (!sesi) return;
    // Sesi kedaluwarsa (401): hapus diam-diam, tombol Daftar/Masuk muncul lagi.
    ambilProfil({ diam: true }).then(setProfil, (err) => err.status === 401 && logout());
  }, [sesi, logout]);
  if (!sesi) return null;
  const peran = LABEL_PERAN[sesi.peran] ?? 'Akun';
  const kode = profil?.anggota?.kode_anggota;
  return {
    to: berandaPeran(sesi.peran),
    nama: profil?.anggota?.nama_sesuai_ktp ?? profil?.username ?? peran,
    sub: kode ? `${peran}, ${kode}` : peran,
  };
}

function Navbar({ aktif, onPilih, sembunyi = false }) {
  const akun = useAkunMasuk();
  const daftar = useRef(null);
  const [pill, setPill] = useState(null);
  const [buka, setBuka] = useState(false);
  const [turun, setTurun] = useState(false);

  // Pill highlight mengikuti posisi menu aktif (diukur ulang saat ukuran layar berubah).
  useLayoutEffect(() => {
    const ukur = () => {
      const el = daftar.current?.querySelector(`[data-id="${aktif}"]`)?.closest('li');
      if (el) setPill({ left: el.offsetLeft, width: el.offsetWidth });
    };
    ukur();
    window.addEventListener('resize', ukur);
    return () => window.removeEventListener('resize', ukur);
  }, [aktif]);

  useEffect(() => {
    const cek = () => setTurun(window.scrollY > 12);
    cek();
    window.addEventListener('scroll', cek, { passive: true });
    return () => window.removeEventListener('scroll', cek);
  }, []);

  const pilih = (id) => {
    setBuka(false);
    onPilih(id);
  };

  return (
    <header
      inert={sembunyi ? '' : undefined}
      className={cn(
        'fixed inset-x-0 top-0 z-50 px-4 pt-3 transition duration-1000 ease-out motion-reduce:transition-none sm:px-6 lg:px-10 lg:pt-5',
        sembunyi && 'pointer-events-none translate-y-15 opacity-0',
      )}
    >
      <div
        className={cn(
          'mx-auto flex max-w-7xl items-center gap-3 transition duration-500 motion-reduce:transition-none',
          turun && '-translate-y-1',
        )}
      >
        <nav
          aria-label="Menu utama"
          className={cn(
            'flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-full bg-secondary py-2 pr-2 pl-2.5 text-white transition-shadow duration-500 sm:min-h-16',
            turun && 'shadow-[0_16px_40px_rgba(14,42,26,0.35)]',
          )}
        >
          <a
            href="#beranda"
            onClick={(e) => {
              e.preventDefault();
              pilih('beranda');
            }}
            className="flex min-w-0 items-center gap-2.5 rounded-full pr-2 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white p-1.5">
              <img src={logo} alt="" data-logo-navbar className="size-full object-contain" />
            </span>
            <span className="truncate font-heading text-base font-bold sm:text-lg">
              KSP Cempaka
            </span>
          </a>
          <ul ref={daftar} className="relative ml-auto hidden items-center lg:flex">
            {pill && (
              <li
                aria-hidden
                style={{ transform: `translateX(${pill.left}px)`, width: pill.width }}
                className="absolute top-0 left-0 h-full rounded-full bg-primary shadow-[0_6px_18px_rgba(182,242,74,0.35)] transition-[transform,width] duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] motion-reduce:transition-none"
              />
            )}
            {MENU.map(([id, label]) => (
              <li key={id} className="relative">
                <a
                  href={`#${id}`}
                  data-id={id}
                  aria-current={aktif === id ? 'location' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    pilih(id);
                  }}
                  className={cn(
                    'flex min-h-11 items-center rounded-full px-5 text-sm font-medium transition-colors duration-300 focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none',
                    aktif === id ? 'text-secondary' : 'text-white/80 hover:text-white',
                  )}
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
          <button
            type="button"
            aria-label={buka ? 'Tutup menu' : 'Buka menu'}
            aria-expanded={buka}
            onClick={() => setBuka(!buka)}
            className="ml-auto flex size-11 shrink-0 items-center justify-center rounded-full bg-white/10 lg:hidden"
          >
            {buka ? <X className="size-5" aria-hidden /> : <Menu className="size-5" aria-hidden />}
          </button>
        </nav>
        {akun ? (
          <ChipProfil
            {...akun}
            className="hidden max-w-64 min-h-14 border border-secondary pr-4 shadow-[0_12px_32px_rgba(14,42,26,0.18)] sm:flex sm:min-h-16 lg:pr-5"
            teksClassName="block"
          />
        ) : (
          <div className="hidden shrink-0 items-center gap-2 sm:flex">
            <Link
              to="/daftar"
              className="flex min-h-14 items-center rounded-full border border-secondary bg-white px-6 text-sm font-semibold text-secondary transition hover:-translate-y-0.5 sm:min-h-16 sm:px-8"
            >
              Daftar
            </Link>
            <Link
              to="/masuk"
              className="flex min-h-14 items-center rounded-full bg-primary px-6 text-sm font-semibold text-secondary transition hover:-translate-y-0.5 sm:min-h-16 sm:px-8"
            >
              Masuk
            </Link>
          </div>
        )}
      </div>

      {/* Ponsel/tablet: daftar menu turun di bawah navbar, highlight ikut bagian aktif. */}
      <div
        className={cn(
          'mx-auto mt-2 max-w-7xl origin-top rounded-3xl bg-secondary p-2 shadow-[0_16px_40px_rgba(14,42,26,0.35)] transition duration-300 lg:hidden',
          buka ? 'scale-y-100 opacity-100' : 'pointer-events-none scale-y-95 opacity-0',
        )}
        inert={buka ? undefined : ''}
      >
        <ul className="space-y-1">
          {MENU.map(([id, label]) => (
            <li key={id}>
              <a
                href={`#${id}`}
                aria-current={aktif === id ? 'location' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  pilih(id);
                }}
                className={cn(
                  'flex min-h-12 items-center rounded-full px-5 text-sm font-medium transition-colors duration-300',
                  aktif === id ? 'bg-primary text-secondary' : 'text-white/80',
                )}
              >
                {label}
              </a>
            </li>
          ))}
        </ul>
        {akun ? (
          <ChipProfil {...akun} className="mt-2 w-full sm:hidden" teksClassName="block" />
        ) : (
          <div className="mt-2 grid grid-cols-2 gap-2 sm:hidden">
            <Link
              to="/daftar"
              className="flex min-h-12 items-center justify-center rounded-full bg-white text-sm font-semibold text-secondary"
            >
              Daftar
            </Link>
            <Link
              to="/masuk"
              className="flex min-h-12 items-center justify-center rounded-full bg-primary text-sm font-semibold text-secondary"
            >
              Masuk
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}

function Hero({ k, setelahOnboarding }) {
  // Setelah onboarding, tunggu lapisan gelapnya memudar dulu supaya hero masuk bertahap terlihat.
  const [awal] = useState(setelahOnboarding ? 900 : 0);
  return (
    <section
      id="beranda"
      className="relative overflow-hidden rounded-b-[40px] bg-white px-4 pt-28 sm:px-6 lg:rounded-b-[64px] lg:pt-36"
    >
      <div className="mx-auto max-w-7xl">
        <h1 className="text-center text-[34px] leading-tight font-bold tracking-tight text-foreground sm:text-5xl lg:text-[64px] lg:leading-[1.1]">
          <Muncul as="span" kabur jarak={60} jeda={awal} className="block">
            <Matahari className="mr-3 inline size-9 animate-berputar align-[-0.1em] motion-reduce:animate-none lg:size-18" />
            Butuh Dana Cepat?
          </Muncul>
          <Muncul as="span" kabur jarak={60} jeda={awal + 150} className="block">
            Gadai Barangmu, <Sorot gelap>Tanpa Ribet</Sorot>
            <GarisAksen className="ml-2 inline h-[0.7em] w-auto align-middle lg:ml-4" />
          </Muncul>
        </h1>

        <div className="relative mt-8 grid items-center gap-8 lg:mt-4 lg:grid-cols-[1fr_600px_1fr]">
          <Muncul kabur jeda={awal + 600} className="order-2 text-center lg:order-1 lg:text-left">
            <Plus className="mx-auto mb-5 size-6 text-success lg:mx-0" aria-hidden />
            <p className="text-base text-muted-foreground lg:max-w-75">
              Ajukan dari HP, cek perkiraan pinjaman sebelum ke kantor, dan pantau jatuh tempo tanpa
              takut lupa. Bunga cuma {angka(k, 'bunga_persen')}% per bulan, tanpa biaya admin &
              denda.
            </p>
            <button
              type="button"
              onClick={() => gulirKe('cara-kerja')}
              className="mt-5 min-h-11 rounded-full border border-border px-6 text-sm font-semibold text-success transition hover:-translate-y-0.5 hover:border-success"
            >
              Lihat Cara Kerja
            </button>
          </Muncul>

          <div className="relative order-1 mx-auto w-full max-w-150 lg:order-2">
            <Muncul jarak={0} skala={0.8} jeda={awal + 200} className="absolute inset-0">
              <Cincin className="absolute inset-x-[2%] top-[14%] aspect-square text-success/30" />
              <div
                aria-hidden
                className="absolute inset-x-[8%] top-[20%] aspect-square rounded-full bg-[#e7f6ec]"
              />
            </Muncul>
            <Muncul
              jarak={120}
              jeda={awal + 350}
              className="relative mx-auto -mb-1 w-[88%] max-w-120"
            >
              <img
                src={heroOrang}
                alt="Anggota koperasi menunjukkan aplikasi KSP Cempaka di HP"
                className="w-full"
              />
              {/* Ponsel/tablet: badan bawah memudar ke putih, tidak terpotong kaku. */}
              <div
                aria-hidden
                className="absolute inset-x-[-14%] bottom-0 h-2/5 bg-linear-to-t from-white from-10% via-white/70 via-45% to-transparent lg:hidden"
              />
              {/* Layar HP digambar ulang (HTML) di atas layar hijau foto supaya tetap tajam. */}
              <div
                aria-hidden
                className="absolute top-[27.2%] left-[14.6%] h-[23.9%] w-[15.2%] overflow-hidden rounded-[16%/7.5%] bg-white"
              >
                <LayarHp />
              </div>
            </Muncul>
            <Muncul
              kabur
              jarak={40}
              jeda={awal + 900}
              className="absolute bottom-[22%] hidden sm:left-0 sm:block lg:left-[-28%]"
            >
              <KartuMelayang
                ikon={Check}
                judul="Pengajuan diterima"
                sub={`Bawa barang dalam ${angka(k, 'batas_kedatangan_hari')} hari`}
              />
            </Muncul>
            <Muncul
              kabur
              jarak={40}
              jeda={awal + 1050}
              className="absolute top-[64%] hidden sm:right-0 sm:block lg:right-[-24%]"
            >
              <KartuMelayang
                ikon={Bell}
                judul="Pengingat jatuh tempo"
                sub="Diingatkan sebelum jatuh tempo"
                jeda={1500}
              />
            </Muncul>
          </div>

          <Muncul kabur jeda={awal + 700} className="order-3 text-center lg:text-right">
            <p aria-hidden className="mb-2 flex justify-center gap-1.5 lg:justify-end">
              {[0, 1, 2, 3, 4].map((i) => (
                <span
                  key={i}
                  className={cn('size-2.5 rounded-full', i < 4 ? 'bg-[#99ff00]' : 'bg-success')}
                />
              ))}
            </p>
            <p className="font-heading text-5xl font-bold text-foreground">&lt; 1 jam</p>
            <p className="mt-2 text-sm text-muted-foreground">
              bukti bayar transfer dicek pengurus
            </p>
            <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#f2ffe0] px-3 py-1 text-xs font-semibold text-secondary">
              <Check className="size-3.5 text-success" aria-hidden /> Rp0 biaya admin & denda
            </p>
          </Muncul>

          <Muncul
            jarak={40}
            jeda={awal + 1200}
            className="absolute bottom-6 left-1/2 z-10 hidden -translate-x-1/2 gap-2 rounded-full bg-secondary p-2 shadow-xl lg:flex"
          >
            <Link
              to="/masuk"
              className="flex min-h-12 items-center rounded-full bg-primary px-6 text-sm font-semibold whitespace-nowrap text-secondary transition hover:-translate-y-0.5"
            >
              Ajukan Gadai Sekarang
            </Link>
            <Link
              to={CEK}
              className="flex min-h-12 items-center rounded-full border border-white/20 px-6 text-sm font-semibold whitespace-nowrap text-white transition hover:-translate-y-0.5"
            >
              Cek Estimasi Barang
            </Link>
          </Muncul>
        </div>
        <Muncul
          jarak={40}
          jeda={awal + 900}
          className="mt-8 flex flex-col gap-2 pb-10 sm:flex-row sm:justify-center lg:hidden"
        >
          <Link
            to="/masuk"
            className="flex min-h-12 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-secondary"
          >
            Ajukan Gadai Sekarang
          </Link>
          <Link
            to={CEK}
            className="flex min-h-12 items-center justify-center rounded-full bg-secondary px-6 text-sm font-semibold text-white"
          >
            Cek Estimasi Barang
          </Link>
        </Muncul>
      </div>
    </section>
  );
}

function Statistik({ k }) {
  const isi = [
    [`${angka(k, 'bunga_persen')}`, '%', 'bunga per bulan'],
    ['Rp', '0', 'biaya admin & denda'],
    [`${angka(k, 'masa_gadai_bulan')}`, ' bulan', 'masa gadai per pinjaman'],
    [`${angka(k, 'jumlah_jenis')}`, ' jenis', 'barang bisa digadaikan'],
  ];
  return (
    <div className="relative isolate mx-auto mt-10 grid max-w-7xl grid-cols-2 gap-y-6 rounded-[28px] border border-white/10 px-4 py-6 md:grid-cols-4 lg:mt-14">
      <Cahaya kuat={0.4} />
      {isi.map(([a, b, ket], i) => (
        <Muncul key={ket} jeda={i * 120} className="text-center">
          <p className="font-heading text-3xl font-bold text-white lg:text-4xl">
            <Hitung teks={a} />
            <span className="text-[#99ff00]">
              <Hitung teks={b} />
            </span>
          </p>
          <p className="mt-1 text-xs text-white/70 sm:text-sm">{ket}</p>
        </Muncul>
      ))}
    </div>
  );
}

function Tentang({ k }) {
  return (
    <div className="relative isolate mx-auto max-w-300 pt-16 lg:pt-24">
      <div className="grid gap-6 lg:grid-cols-2 lg:items-end">
        <Muncul
          as="h2"
          kabur
          className="text-3xl leading-tight font-bold text-foreground lg:text-[40px]"
        >
          Pinjaman Cepat,
          <br />
          Biaya Jelas dari Awal
        </Muncul>
        <Muncul kabur jeda={150}>
          <TeksGulir
            teks="Tidak ada biaya tersembunyi. Sebelum mengajukan, Anda sudah tahu kisaran pinjaman dan bunga per bulannya. Setelah dana cair, tagihan, jatuh tempo, dan kuitansi tercatat rapi di akun Anda."
            className="text-sm leading-relaxed text-muted-foreground lg:text-base"
          />
        </Muncul>
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_380px]">
        <Muncul
          kabur
          jarak={56}
          jeda={300}
          className="flex flex-col overflow-hidden rounded-4xl bg-white p-6 pb-0 sm:p-10 sm:pb-0"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm text-muted-foreground">
                Perkiraan pinjaman, Asus VivoBook 14 (2023)
              </p>
              <p className="mt-1 font-heading text-4xl font-bold text-[#0b5d2a] sm:text-5xl">
                Rp3,7 – 4,2 juta
              </p>
            </div>
            <span className="flex size-14 shrink-0 animate-melayang items-center justify-center rounded-full bg-[#99ff00] motion-reduce:animate-none">
              <Wallet className="size-6 text-secondary" aria-hidden />
            </span>
          </div>
          <div className="mt-8 mb-8 grid gap-3 sm:grid-cols-3">
            {[
              [
                'Bunga per bulan',
                k?.bunga_persen != null
                  ? `± Rp${Math.round((CONTOH_MAKS * k.bunga_persen) / 100).toLocaleString('id-ID')}`
                  : '–',
              ],
              ['Biaya admin', 'Rp0'],
              ['Masa gadai', `${angka(k, 'masa_gadai_bulan')} bulan`],
            ].map(([a, b]) => (
              <div key={a} className="rounded-2xl bg-[#f5f7f6] px-5 py-4">
                <p className="text-xs text-muted-foreground">{a}</p>
                <p className="mt-1 font-heading text-lg font-bold text-foreground">{b}</p>
              </div>
            ))}
          </div>
          <Link
            to={CEK}
            className="mt-auto flex min-h-12 items-center gap-2 rounded-t-2xl bg-[#99ff00] px-6 text-xs font-bold tracking-wider text-secondary uppercase transition hover:bg-[#8ae600]"
          >
            <Check className="size-4" aria-hidden /> Cek gratis sebelum datang ke kantor
          </Link>
        </Muncul>
        <Muncul
          kabur
          jarak={56}
          jeda={450}
          className="flex flex-col rounded-4xl bg-primary p-6 sm:p-9"
        >
          <img
            src={pengingat}
            alt=""
            className="w-55 max-w-full animate-melayang motion-reduce:animate-none"
          />
          <h3 className="mt-4 text-2xl leading-tight font-bold text-secondary">
            Telat bayar? Barang tidak langsung dilelang
          </h3>
          <p className="mt-3 text-sm text-secondary/80">
            Anda diingatkan sebelum jatuh tempo. Barang baru bisa dilelang jika{' '}
            {angka(k, 'batas_lelang_bulan')} kali jatuh tempo terlewat.
          </p>
        </Muncul>
      </div>

      <Muncul kabur jarak={56} className="relative mt-6 overflow-hidden rounded-4xl bg-[#0b5d2a]">
        <img
          src={fotoKantor}
          alt="Pengurus koperasi memeriksa barang anggota di kantor"
          className="h-60 w-full object-cover sm:h-80 lg:absolute lg:inset-y-0 lg:right-0 lg:h-full lg:w-[60%]"
        />
        <div
          aria-hidden
          className="absolute inset-y-0 left-[38%] hidden w-[22%] bg-linear-to-r from-[#0b5d2a] to-transparent lg:block"
        />
        <div className="relative p-6 sm:p-10 lg:w-[42%] lg:py-16">
          <span className="inline-block rounded-full bg-[#99ff00] px-3 py-1 text-xs font-bold tracking-wider text-secondary uppercase">
            Dilayani langsung
          </span>
          <h3 className="mt-4 text-3xl leading-tight font-bold text-white">
            Barang Anda diperiksa langsung oleh pengurus
          </h3>
          <p className="mt-3 text-sm text-white/75">
            Datang ke kantor koperasi cukup sekali, saat membawa barang. Selebihnya, pantau dari HP.
          </p>
        </div>
      </Muncul>
    </div>
  );
}

function Barang({ k }) {
  return (
    <section id="barang" className="relative isolate mx-auto max-w-300 scroll-mt-28 pt-20 lg:pt-28">
      <div className="grid gap-6 lg:grid-cols-2 lg:items-end">
        <Muncul
          as="h2"
          kabur
          className="text-3xl leading-tight font-bold text-foreground lg:text-[40px]"
        >
          Barang Apa Saja
          <br />
          yang <Sorot gelap>Bisa Digadai?</Sorot>
        </Muncul>
        <Muncul kabur jeda={150} className="lg:text-right">
          <p className="text-sm leading-relaxed text-muted-foreground lg:ml-auto lg:max-w-105 lg:text-left lg:text-base">
            Barang elektronik, kendaraan, sampai perhiasan emas. Cek dulu kisaran pinjamannya
            berdasarkan merek, model, dan tahun secara gratis.
          </p>
          <Link
            to={CEK}
            className="mt-5 inline-flex min-h-11 items-center rounded-full bg-primary px-6 text-sm font-semibold text-secondary transition hover:-translate-y-0.5"
          >
            Cek Estimasi Barang
          </Link>
        </Muncul>
      </div>
      <ul className="mt-10 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
        {BARANG.map(([nama, garis], i) => (
          // Gelombang diagonal: kolom + baris (grid 5 kolom di laptop).
          <Muncul as="li" key={nama} jarak={48} jeda={((i % 5) + Math.floor(i / 5)) * 90}>
            <Link
              to={CEK}
              className="group flex h-full min-h-38.5 flex-col rounded-3xl border border-[#e4e7ec] bg-white p-5 transition duration-300 hover:-translate-y-1.5 hover:shadow-[0_16px_32px_rgba(14,42,26,0.1)]"
            >
              <span className="flex items-start justify-between">
                <span className="flex size-10 items-center justify-center rounded-full border border-[#e4e7ec] bg-white transition duration-300 group-hover:scale-110">
                  <svg
                    aria-hidden
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="#0b5d2a"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="size-5"
                  >
                    {garis.map((d) => (
                      <path key={d} d={d} />
                    ))}
                  </svg>
                </span>
                <ChevronRight
                  className="size-5 text-[#667085] transition group-hover:translate-x-1"
                  aria-hidden
                />
              </span>
              <span className="mt-auto pt-4">
                <span className="block font-heading text-lg leading-tight font-bold text-foreground">
                  {nama}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  Lihat kisaran pinjaman
                </span>
              </span>
            </Link>
          </Muncul>
        ))}
        <Muncul as="li" jarak={48} jeda={450}>
          <Link
            to="/anggota/asisten"
            className="flex h-full min-h-38.5 flex-col rounded-3xl bg-[#99ff00] p-5 transition duration-300 hover:-translate-y-1.5"
          >
            <span className="flex size-10 items-center justify-center rounded-full bg-secondary">
              <MessageSquareText className="size-4 text-[#99ff00]" aria-hidden />
            </span>
            <span className="mt-auto pt-4">
              <span className="block font-heading text-lg font-bold text-secondary">
                Barang lain?
              </span>
              <span className="mt-1 block text-xs text-secondary/80">Tanya asisten virtual</span>
            </span>
          </Link>
        </Muncul>
      </ul>
      <p className="mt-6 text-xs text-muted-foreground">
        Kisaran pinjaman berbeda per jenis barang, s.d. {angka(k, 'persen_maks_tertinggi')}% dari
        nilai taksiran. Angka di aplikasi adalah perkiraan; nilai akhir ditentukan setelah barang
        diperiksa di kantor.
      </p>
    </section>
  );
}

const OBROLAN = [
  ['saya', 'Barang apa saja yang bisa digadai?'],
  [
    'asisten',
    'Laptop, smartphone, motor, sepeda, perhiasan emas, sampai kulkas & AC. Cek kisaran pinjamannya di menu Cek Barang & Estimasi.',
  ],
  ['saya', 'Oke, saya cek dulu!'],
];

function Layanan() {
  const layanan = [
    ['Ajukan Gadai dari HP', '/masuk'],
    ['Cek Estimasi Pinjaman, Gratis', CEK],
    ['Bayar Bunga via Transfer', '/masuk'],
    ['Tebus Kapan Saja + Kuitansi Digital', '/masuk'],
  ];
  return (
    <section
      id="layanan"
      className="mx-auto mt-16 max-w-7xl scroll-mt-28 rounded-[40px] border border-white/10 bg-white/4 p-5 sm:p-10 lg:mt-24 lg:p-14"
    >
      <div className="grid gap-6 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)_230px]">
        <div>
          <Muncul kabur>
            <h2 className="text-3xl font-bold text-white lg:text-[40px]">
              Layanan <Sorot gelap>Kami</Sorot>
            </h2>
            <p className="mt-4 text-sm text-white/75">
              Dari pengajuan sampai barang kembali ke tangan Anda, semuanya bisa dipantau dari HP.
            </p>
          </Muncul>
          <ol className="mt-6 space-y-3">
            {layanan.map(([teks, ke], i) => (
              <Muncul as="li" key={teks} jarak={24} jeda={200 + i * 120}>
                <Link
                  to={ke}
                  className="group flex min-h-14 items-center gap-4 rounded-full border border-white/15 px-6 text-sm font-semibold text-white transition hover:border-primary/60 hover:bg-white/5"
                >
                  <span className="font-heading text-[#99ff00]">0{i + 1}</span>
                  <span className="min-w-0 flex-1">{teks}</span>
                  <ChevronRight
                    className="size-5 shrink-0 transition group-hover:translate-x-1"
                    aria-hidden
                  />
                </Link>
              </Muncul>
            ))}
          </ol>
        </div>

        <Muncul jeda={300} jarak={48} className="rounded-4xl bg-white p-5 sm:p-7">
          <div className="flex items-center gap-3">
            <span className="flex size-11 items-center justify-center rounded-full bg-[#e7f6ec]">
              <MessageSquareText className="size-5 text-success" aria-hidden />
            </span>
            <span>
              <span className="block text-sm font-semibold text-foreground">Asisten Cempaka</span>
              <span className="flex items-center gap-1.5 text-xs text-success">
                <span className="size-2 rounded-full bg-success" /> Online, balas otomatis
              </span>
            </span>
          </div>
          <ul className="mt-5 space-y-3 text-sm">
            {OBROLAN.map(([dari, teks], i) => (
              <Muncul
                as="li"
                key={teks}
                jeda={800 + i * 600}
                className={cn('flex', dari === 'saya' ? 'justify-end' : 'justify-start')}
              >
                <span
                  className={cn(
                    'max-w-[85%] rounded-2xl px-4 py-3',
                    dari === 'saya' ? 'bg-secondary text-white' : 'bg-muted text-foreground',
                  )}
                >
                  {teks}
                </span>
              </Muncul>
            ))}
          </ul>
        </Muncul>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
          <Muncul jarak={48} jeda={500}>
            <button
              type="button"
              onClick={() => gulirKe('cara-kerja')}
              className="group flex h-full min-h-44 w-full flex-col rounded-[28px] bg-white/10 p-6 text-left transition hover:-translate-y-1"
            >
              <span className="text-sm text-white/70">Penasaran alur gadainya?</span>
              <span className="mt-auto flex items-end justify-between gap-3 pt-6">
                <span className="font-heading text-lg leading-tight font-bold text-white">
                  Lihat cara kerjanya
                </span>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white transition group-hover:translate-x-1">
                  <ChevronRight className="size-5 text-secondary" aria-hidden />
                </span>
              </span>
            </button>
          </Muncul>
          <Muncul jarak={48} jeda={650}>
            <Link
              to={CEK}
              className="group flex h-full min-h-44 flex-col rounded-[28px] bg-[#99ff00] p-6 transition hover:-translate-y-1"
            >
              <span className="text-sm text-secondary/80">
                Ingin tahu berapa nilai barang Anda?
              </span>
              <span className="mt-auto flex items-end justify-between gap-3 pt-6">
                <span className="font-heading text-lg leading-tight font-bold text-secondary">
                  Cek estimasi sekarang
                </span>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white transition group-hover:translate-x-1">
                  <ChevronRight className="size-5 text-secondary" aria-hidden />
                </span>
              </span>
            </Link>
          </Muncul>
        </div>
      </div>
    </section>
  );
}

function Tagline() {
  const ref = useRef(null);
  useProgresGulir(ref);
  return (
    <div ref={ref} className="relative isolate mx-auto mt-20 max-w-7xl text-center lg:mt-28">
      <Cahaya kuat={0.7} lime className="left-[48%]" />
      {/* Kata per kata naik dari blur, lalu bergeser pelan ke kiri mengikuti guliran. */}
      <p
        style={{ transform: 'translateX(calc((0.5 - var(--p, 0.5)) * var(--geser)))' }}
        className="mx-auto flex w-fit flex-wrap items-center justify-center gap-x-6 [--geser:0px] xl:[--geser:8vw] gap-y-2 font-heading text-5xl font-bold text-white sm:text-6xl lg:text-[88px]"
      >
        {['Cepat', '*', 'Akurat', '*', 'Transparan'].map((kata, i) =>
          kata === '*' ? (
            <Muncul as="span" key={i} kabur jarak={40} jeda={i * 140} className="inline-flex">
              <Sparkle
                className="size-8 animate-berputar fill-[#99ff00] text-[#99ff00] motion-reduce:animate-none"
                aria-hidden
              />
            </Muncul>
          ) : (
            <Muncul as="span" key={i} kabur jarak={40} jeda={i * 140}>
              {kata}
            </Muncul>
          ),
        )}
      </p>
      <Muncul aria-hidden jeda={700} jarak={0} className="mt-8 flex items-center gap-4">
        <span className="h-px flex-1 bg-white/15" />
        <Sparkle className="size-4 fill-white text-white" />
        <span className="h-px flex-1 bg-white/15" />
      </Muncul>
    </div>
  );
}

function CaraKerja({ k }) {
  const langkah = [
    [
      langkah1,
      'Daftar & ajukan dari HP',
      'Daftar sekali pakai KTP (verifikasi biasanya 1 hari kerja), lalu ajukan barang beserta fotonya.',
    ],
    [
      langkah2,
      'Ditinjau pengurus',
      'Anda dapat notifikasi saat pengajuan diterima, tanpa perlu bolak-balik ke kantor.',
    ],
    [
      langkah3,
      'Bawa barang ke kantor',
      `Paling lambat ${angka(k, 'batas_kedatangan_hari')} hari setelah diterima. Barang diperiksa langsung di tempat.`,
    ],
    [
      langkah4,
      'Dana cair',
      `Transaksi langsung tercatat. Tebus kapan saja dalam masa gadai ${angka(k, 'masa_gadai_bulan')} bulan.`,
    ],
  ];
  return (
    <section
      id="cara-kerja"
      className="relative mx-auto mt-16 max-w-7xl scroll-mt-28 rounded-[40px] border border-white/10 bg-white/4 p-5 sm:p-10 lg:p-14"
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <Muncul as="h2" kabur className="text-3xl font-bold text-white lg:text-[40px]">
          Cara <Sorot gelap>Kerjanya</Sorot>
        </Muncul>
        <Muncul
          as="span"
          jeda={150}
          className="inline-flex min-h-11 items-center gap-3 rounded-full bg-white px-5 text-xs font-semibold text-secondary"
        >
          4 langkah, tanpa antre lama
          <span className="flex size-7 items-center justify-center rounded-full bg-[#99ff00]">
            <Check className="size-4" aria-hidden />
          </span>
        </Muncul>
      </div>
      <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {langkah.map(([gambar, judul, isi], i) => (
          <Muncul
            as="li"
            key={judul}
            // Bergantian: langkah ganjil naik dari bawah, genap turun dari atas.
            jarak={i % 2 ? -48 : 48}
            jeda={200 + i * 180}
            className="group rounded-[28px] bg-white p-6 transition duration-300 hover:-translate-y-1.5"
          >
            <div className="flex items-start justify-between">
              <img
                src={gambar}
                alt=""
                className="size-24 object-contain transition duration-300 group-hover:scale-105"
              />
              <span className="rounded-full bg-secondary px-3 py-1 font-heading text-xs font-bold text-[#99ff00]">
                0{i + 1}
              </span>
            </div>
            <h3 className="mt-4 text-lg font-bold text-foreground">{judul}</h3>
            <p className="mt-2 text-sm text-muted-foreground">{isi}</p>
          </Muncul>
        ))}
      </ol>
    </section>
  );
}

function Pita({ k }) {
  const ref = useRef(null);
  useProgresGulir(ref);
  // Pita bergeser masuk dari kiri (Figma: 420px) sampai pas di tengah layar.
  const geser = { transform: 'translateX(calc(min(0px, (var(--p, 0.5) - 0.5) * 840px)))' };
  const isi = [
    'Tanpa Biaya Admin',
    `Bunga ${angka(k, 'bunga_persen')}% per Bulan`,
    'Cek Estimasi Gratis',
    'Pengingat Jatuh Tempo',
    'Bayar via Transfer',
    'Kuitansi Digital',
  ];
  const baris = (terang) =>
    [0, 1].map((salinan) => (
      <span
        key={salinan}
        aria-hidden={salinan === 1 || !terang}
        className="flex shrink-0 items-center"
      >
        {isi.map((t) => (
          <span key={t} className="flex items-center gap-8 pr-8 whitespace-nowrap">
            {t}
            <Plus className="size-5" strokeWidth={3} aria-hidden />
          </span>
        ))}
      </span>
    ));
  return (
    <div ref={ref} className="relative my-20 overflow-hidden py-10 lg:my-28">
      <div
        style={geser}
        className="-rotate-2 bg-[#99ff00] py-3 font-heading text-lg font-bold text-secondary sm:text-xl"
      >
        <div className="flex w-max animate-berjalan motion-reduce:animate-none">{baris(true)}</div>
      </div>
      <div
        aria-hidden
        style={geser}
        className="mt-1 rotate-1 bg-white/5 py-3 font-heading text-lg font-bold text-white/30 sm:text-xl"
      >
        <div className="flex w-max animate-berjalan [animation-direction:reverse] motion-reduce:animate-none">
          {baris(false)}
        </div>
      </div>
    </div>
  );
}

function Ajakan() {
  return (
    <section className="relative isolate mx-auto grid max-w-300 items-center gap-10 lg:grid-cols-[1.15fr_1fr]">
      <Cahaya kuat={0.55} />
      <Muncul kabur className="text-center lg:text-left">
        <h2 className="text-4xl leading-tight font-bold text-white lg:text-5xl xl:whitespace-nowrap">
          Ubah Barangmu Jadi Dana
        </h2>
        <TeksGulir
          teks="Daftar sekali pakai KTP, cek perkiraan pinjamannya, lalu ajukan dari HP. Tanpa biaya admin, tanpa denda."
          className="mt-4 text-sm text-white lg:max-w-115 lg:text-base"
        />
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-center lg:justify-start">
          <Link
            to="/masuk"
            className="flex min-h-12 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-secondary transition hover:-translate-y-0.5"
          >
            Ajukan Gadai Sekarang
          </Link>
          <Link
            to="/daftar"
            className="flex min-h-12 items-center justify-center rounded-full border border-white/30 px-6 text-sm font-semibold text-white transition hover:-translate-y-0.5"
          >
            Daftar dengan KTP
          </Link>
        </div>
      </Muncul>
      {/* Lingkaran, model, lalu kartu naik dengan jarak berbeda (Figma CTA A → B). */}
      <div className="relative mx-auto w-full max-w-140">
        {/*
          Kotak selebar cincin (foto 5/6 lebarnya) karena mask memotong isi di luar kotak.
          Lingkaran diukur dari foto (896×1200): berakhir di 86% tinggi, di belakang badan, jadi
          tetap bulat. Bagian bawah semuanya memudar (mask) ke latar asli bagian ini.
        */}
        <div
          style={{ maskImage: 'linear-gradient(to bottom, #000 84%, transparent)' }}
          className="relative mx-auto w-[84%] max-w-116.5 sm:mr-0"
        >
          <Muncul aria-hidden jeda={250} jarak={136} className="absolute top-[1%] left-0 w-full">
            <Cincin className="w-full text-primary/40" />
          </Muncul>
          <Muncul
            aria-hidden
            jeda={250}
            jarak={114}
            className="absolute top-[6%] left-[5.4%] aspect-square w-[89.2%] rounded-full bg-[#0b5d2a]"
          />
          <Muncul jeda={400} jarak={158} className="relative mx-auto w-5/6">
            <img src={ctaOrang} alt="Anggota koperasi tersenyum memegang HP" className="w-full" />
          </Muncul>
        </div>
        <Muncul
          jeda={600}
          jarak={202}
          className="relative mt-4 space-y-2.5 sm:absolute sm:top-[50%] sm:left-0 sm:mt-0 lg:left-[-9%] sm:w-[64%] sm:max-w-82"
        >
          <KartuMelayang
            ikon={Check}
            judul="Pengajuan diterima"
            sub="PG-2611-0020, Motor Vixion, baru saja"
            className="py-2.5"
          />
          <KartuMelayang
            ikon={Bell}
            judul="Jatuh tempo 5 hari lagi"
            sub="Bayar bunga sebelum 5 Des 2026"
            jeda={800}
            className="py-2.5"
            warnaIkon="bg-[#fef3e2] text-warning"
          />
          <KartuMelayang
            ikon={FileText}
            judul="Kuitansi tersimpan"
            sub="Pembayaran bunga Rp 258.000"
            jeda={1600}
            className="py-2.5"
            warnaIkon="bg-[#f2ffe0] text-success"
          />
        </Muncul>
      </div>
    </section>
  );
}

function Kaki() {
  const kolom = [
    [
      'Layanan',
      [
        ['Pengajuan Gadai', '/anggota/ajukan'],
        ['Cek Estimasi Barang', CEK],
        ['Pembayaran Bunga', '/anggota/gadai'],
        ['Penebusan Barang', '/anggota/gadai'],
      ],
    ],
    [
      'Akun',
      [
        ['Masuk Anggota', '/masuk'],
        ['Daftar dengan KTP', '/daftar'],
        ['Lupa Kata Sandi', '/masuk'],
        ['Asisten Virtual', '/anggota/asisten'],
      ],
    ],
  ];
  return (
    <footer
      id="kontak"
      className="mt-20 scroll-mt-28 rounded-t-[40px] bg-primary px-4 py-8 text-secondary sm:px-6 lg:mt-28 lg:rounded-t-[64px] lg:px-10 lg:py-10"
    >
      <div className="mx-auto grid max-w-7xl gap-6 lg:grid-cols-[1fr_auto] lg:gap-12">
        <Muncul>
          <div className="flex items-center gap-3">
            <span className="flex size-12 items-center justify-center rounded-full bg-white p-2">
              <img src={logo} alt="" className="size-full object-contain" />
            </span>
            <span>
              <span className="block font-heading text-2xl font-bold">KSP Cempaka</span>
              <span className="block text-sm font-semibold text-success">Charta Sejahtera</span>
            </span>
          </div>
          <p className="mt-3 max-w-85 text-sm">
            Platform pencatatan dan pemantauan transaksi gadai yang terpusat untuk pelayanan
            koperasi yang lebih cepat, akurat, dan transparan.
          </p>
        </Muncul>
        <div className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:gap-10">
          {kolom.map(([judul, isi]) => (
            <Muncul key={judul}>
              <h3 className="text-xs font-bold tracking-wider uppercase">{judul}</h3>
              <ul className="mt-3 space-y-1">
                {isi.map(([teks, ke]) => (
                  <li key={teks}>
                    <Link
                      to={ke}
                      className="inline-flex min-h-8 items-center text-sm hover:underline"
                    >
                      {teks}
                    </Link>
                  </li>
                ))}
              </ul>
            </Muncul>
          ))}
          <Muncul className="col-span-2 sm:col-span-1">
            <h3 className="text-xs font-bold tracking-wider uppercase">Kontak</h3>
            <address className="mt-3 space-y-1 text-sm not-italic sm:max-w-55">
              <p>{ALAMAT_KANTOR}</p>
              <p>{JAM_KANTOR}</p>
              <p>{TELEPON_KANTOR}</p>
            </address>
          </Muncul>
        </div>
      </div>
      <p className="mx-auto mt-6 max-w-7xl border-t border-secondary/15 pt-4 text-xs">
        © {TAHUN} KSP Cempaka Charta Sejahtera. Seluruh hak dilindungi.
      </p>
    </footer>
  );
}

export function LandingPage() {
  const [k, setK] = useState(null);
  const [aktif, setAktif] = useState('beranda');
  const [onboarding, setOnboarding] = useState(perluOnboarding);
  const [terbuka, setTerbuka] = useState(!onboarding);

  useEffect(() => {
    document.title = 'KSP Cempaka, Gadai Tanpa Ribet';
    ambilKetentuan().then(setK, () => {});
  }, []);

  // Scroll spy: bagian terakhir yang atasnya sudah melewati 45% layar; di dasar halaman = Kontak.
  // Saat gulir karena klik menu, highlight dikunci ke tujuan sampai guliran berhenti.
  const kunci = useRef(null);
  useEffect(() => {
    let jeda;
    const cek = () => {
      clearTimeout(jeda);
      jeda = setTimeout(() => (kunci.current = null), 150);
      if (kunci.current) return;
      const dasar =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const lewat = MENU.filter(([id]) => {
        const el = document.getElementById(id);
        return el && el.getBoundingClientRect().top <= window.innerHeight * 0.45;
      });
      setAktif(dasar ? MENU.at(-1)[0] : (lewat.at(-1)?.[0] ?? MENU[0][0]));
    };
    window.addEventListener('scroll', cek, { passive: true });
    return () => {
      clearTimeout(jeda);
      window.removeEventListener('scroll', cek);
    };
  }, []);

  const pilih = (id) => {
    kunci.current = id;
    setAktif(id);
    gulirKe(id);
  };

  return (
    <div className="min-h-dvh overflow-x-clip bg-secondary">
      <a
        href="#isi"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-60 focus:rounded-full focus:bg-white focus:px-4 focus:py-2"
      >
        Lewati ke isi
      </a>
      {onboarding && (
        <Onboarding
          ticker={[
            `Bunga ${angka(k, 'bunga_persen')}% per bulan`,
            'Rp0 biaya admin dan denda',
            `Maksimal ${angka(k, 'persen_maks_tertinggi')}% dari taksiran`,
          ]}
          onBuka={setTerbuka}
          onSelesai={setOnboarding}
        />
      )}
      <Navbar aktif={aktif} onPilih={pilih} sembunyi={!terbuka} />
      {/* Isi dipasang saat onboarding membuka landing, supaya animasi hero berjalan setelahnya. */}
      {terbuka && (
        <main id="isi">
          <Hero k={k} setelahOnboarding={onboarding} />
          <div className="px-4 pb-16 sm:px-6 lg:px-10 lg:pb-24">
            <Statistik k={k} />
          </div>
          {/* Figma: bagian Biaya Jelas & Barang berlatar terang di antara dua bagian gelap. */}
          <div className="relative bg-[#f5f7f6] px-4 pb-20 sm:px-6 lg:px-10 lg:pb-28">
            <Tentang k={k} />
            <Barang k={k} />
          </div>
          <div className="px-4 sm:px-6 lg:px-10">
            <Layanan />
            <Tagline />
            <CaraKerja k={k} />
          </div>
          <Pita k={k} />
          <div className="px-4 sm:px-6 lg:px-10">
            <Ajakan />
          </div>
          <Kaki />
        </main>
      )}
    </div>
  );
}
