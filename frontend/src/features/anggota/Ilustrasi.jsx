import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Bike,
  CookingPot,
  Fan,
  Gem,
  Laptop,
  Microwave,
  Motorbike,
  Package,
  Refrigerator,
  Smartphone,
  Tv,
} from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Ilustrasi 3D anggota sesuai Figma "Ilustrasi 3D & Ikon": Hero, Spot, Banner halaman, halaman kosong.
 * Modul: anggota · Penanggung jawab: Hafizh
 * Gambar diekspor dari Figma (WebP 2×) ke assets/ilustrasi; nama berkas = kunci di bawah.
 */
const gambar = import.meta.glob('../../assets/ilustrasi/*.webp', {
  eager: true,
  import: 'default',
});
/** URL gambar ilustrasi menurut nama berkas tanpa ekstensi, mis. 'panduan-ktp'. */
export const srcIlustrasi = (nama) => gambar[`../../assets/ilustrasi/${nama}.webp`];

/**
 * Hero: objek 3D di atas panggung (panggung sudah ikut di gambar). Maks 1 per halaman.
 * @param {{ nama: string, ukuran?: 'L'|'M', className?: string }} props
 *   nama: berkas hero-*, mis. 'hero-kosong-pengajuan'. L = 280×184 (halaman), M = 202×132 (nota, pop-up).
 */
export function Hero({ nama, ukuran = 'L', className }) {
  return (
    <img
      src={srcIlustrasi(nama)}
      alt=""
      aria-hidden
      loading="lazy"
      className={cn('mx-auto', ukuran === 'L' ? 'h-46 w-70' : 'h-33 w-50.5', className)}
    />
  );
}

/**
 * Spot: objek 3D kecil tanpa kotak. 48 px di kartu ringkasan, 56 px di kepala konfirmasi.
 * @param {{ nama: string, besar?: boolean, className?: string }} props nama: berkas spot-*, mis. 'spot-dompet'
 */
export function Spot({ nama, besar, className }) {
  return (
    <img
      src={srcIlustrasi(nama)}
      alt=""
      aria-hidden
      loading="lazy"
      className={cn('shrink-0', besar ? 'size-14' : 'size-12', className)}
    />
  );
}

const NADA = {
  hijau: 'bg-[#e7f6ec] [--label:#0b5d2a]',
  lime: 'bg-[#f2ffe0] [--label:#0b5d2a]',
  info: 'bg-[#e8f0fe] [--label:#2563eb]',
  hangat: 'bg-[#fef4e2] [--label:#d97706]',
};

/**
 * Banner kepala halaman fitur (Cek Barang, Pengajuan Saya, Gadai Saya, Bayar & Tebus, Asisten).
 * Jangan dipakai bersama Hero halaman kosong. Dekorasi besar mulai 768 px; di HP (< 640 px) diorama
 * kecil di kanan (Figma mobile "Banner halaman"); di antaranya tanpa dekorasi.
 * @param {{ nada?: keyof NADA, label: string, judul: string, deskripsi: string, diorama: string,
 *   tombol?: { label: string, to?: string, onClick?: () => void } }} props
 *   diorama: berkas banner-*, mis. 'banner-gadai'.
 */
export function BannerHalaman({ nada = 'hijau', label, judul, deskripsi, diorama, tombol }) {
  const kelasTombol =
    'mt-3 inline-flex min-h-11 items-center gap-1.5 rounded-full bg-background pr-3.5 pl-4 text-sm font-semibold hover:bg-background/80 max-sm:mt-2 max-sm:min-h-0 max-sm:py-1.5 max-sm:pr-2.5 max-sm:pl-3 max-sm:text-xs md:min-h-9';
  return (
    <section
      className={cn(
        'relative overflow-hidden rounded-[28px] px-5 py-6 max-sm:flex max-sm:min-h-44 max-sm:items-center max-sm:gap-1 max-sm:rounded-[20px] max-sm:py-4 max-sm:pr-0 max-sm:pl-4 md:min-h-38 md:py-8 md:pr-9 md:pl-10',
        NADA[nada],
      )}
    >
      <div aria-hidden className="absolute right-0 bottom-0 hidden h-38 w-105 md:block">
        <span className="absolute top-[-40px] left-32 size-75 rounded-full bg-white/60" />
        <SinarBanner className="absolute top-[-170px] left-[-2px] size-140 opacity-30" />
        <img
          src={srcIlustrasi(diorama)}
          alt=""
          loading="lazy"
          className="absolute top-0 left-33 h-43 w-70 object-contain"
        />
      </div>
      <div className="relative flex max-w-130 flex-col gap-1.5 max-sm:min-w-0 max-sm:flex-1 max-sm:gap-1 md:max-w-[min(520px,calc(100%-22rem))]">
        <p className="text-xs font-semibold tracking-[0.6px] text-(--label) uppercase max-sm:text-[10px] max-sm:leading-3.5">
          {label}
        </p>
        <h2 className="text-xl leading-7 font-bold tracking-[-0.2px] max-sm:text-base max-sm:leading-5.5 max-sm:tracking-normal">
          {judul}
        </h2>
        <p className="text-sm text-muted-foreground max-sm:text-xs max-sm:leading-4 max-sm:font-medium">
          {deskripsi}
        </p>
        {tombol &&
          (tombol.to ? (
            <Link to={tombol.to} className={cn(kelasTombol, 'self-start')}>
              {tombol.label} <ArrowRight className="size-4 max-sm:size-3.5" aria-hidden />
            </Link>
          ) : (
            <button
              type="button"
              onClick={tombol.onClick}
              className={cn(kelasTombol, 'self-start')}
            >
              {tombol.label} <ArrowRight className="size-4 max-sm:size-3.5" aria-hidden />
            </button>
          ))}
      </div>
      <div aria-hidden className="relative -my-4 w-37.5 shrink-0 self-stretch sm:hidden">
        <span className="absolute top-6 left-2 size-37.5 rounded-full bg-white/60" />
        <img
          src={srcIlustrasi(diorama)}
          alt=""
          loading="lazy"
          className="absolute -right-1.5 bottom-0 h-28 w-40 object-contain"
        />
      </div>
    </section>
  );
}

// Sinar matahari di belakang diorama (vektor "Sinar" Figma).
function SinarBanner({ className }) {
  return (
    <svg viewBox="0 0 560 560" className={className} fill="white">
      <path d="M280 280H550.667L549.173 308.28L280 280ZM280 280L530.04 383.6L517.907 409.173L280 280ZM280 280L471.427 471.427L450.333 490.373L280 280ZM280 280L383.6 530.04L356.907 539.56L280 280ZM280 280V550.667L251.72 549.173L280 280ZM280 280L176.4 530.04L150.827 517.907L280 280ZM280 280L88.5733 471.427L69.6267 450.333L280 280ZM280 280L29.96 383.6L20.44 356.907L280 280ZM280 280H9.33333L10.8267 251.72L280 280ZM280 280L29.96 176.4L42.0933 150.827L280 280ZM280 280L88.5733 88.5733L109.667 69.6267L280 280ZM280 280L176.4 29.96L203.093 20.44L280 280ZM280 280V9.33333L308.28 10.8267L280 280ZM280 280L383.6 29.96L409.173 42.0933L280 280ZM280 280L471.427 88.5733L490.373 109.667L280 280ZM280 280L530.04 176.4L539.56 203.093L280 280Z" />
    </svg>
  );
}

/**
 * Halaman kosong: Hero + judul + 1 kalimat + 1 aksi (opsional).
 * @param {{ hero: string, judul: string, teks: string, aksi?: any }} props aksi: tombol/tautan jadi
 */
export function Kosong({ hero, judul, teks, aksi }) {
  return (
    <div className="flex flex-col items-center px-4 py-12 text-center sm:py-20">
      <Hero nama={hero} className="max-w-full object-contain" />
      <h2 className="mt-6 text-lg font-bold">{judul}</h2>
      <p className="mt-2 max-w-100 text-sm text-muted-foreground">{teks}</p>
      {aksi && <div className="mt-8">{aksi}</div>}
    </div>
  );
}

// Ikon garis per jenis barang (Figma "Ikon garis"); jenis lain memakai Package.
const IKON_JENIS = [
  [/laptop/i, Laptop],
  [/smartphone|ponsel/i, Smartphone],
  [/motor/i, Motorbike],
  [/sepeda/i, Bike],
  [/tv|televisi/i, Tv],
  [/kulkas/i, Refrigerator],
  [/kompor/i, CookingPot],
  [/kipas|ac\b/i, Fan],
  [/rice cooker|magic/i, Microwave],
  [/emas|perhiasan/i, Gem],
];
/** @param {string} [jenis] nama jenis barang, mis. 'Laptop' */
export const ikonJenis = (jenis = '') => IKON_JENIS.find(([re]) => re.test(jenis))?.[1] ?? Package;

/**
 * Ikon garis: ikon 20 px hijau tua dalam lingkaran bergaris 40 px, untuk baris daftar & notifikasi.
 * @param {{ ikon: any, className?: string, kelasIkon?: string }} props
 */
export function IkonGaris({ ikon: Ikon, className, kelasIkon }) {
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-10 shrink-0 items-center justify-center rounded-full border border-border bg-background',
        className,
      )}
    >
      <Ikon className={cn('size-5 text-[#0b5d2a]', kelasIkon)} strokeWidth={2} />
    </span>
  );
}

/** Spot 3D untuk kepala konfirmasi pengajuan menurut jenis barang. */
export const spotJenis = (jenis = '') =>
  /laptop/i.test(jenis)
    ? 'spot-laptop'
    : /smartphone|ponsel/i.test(jenis)
      ? 'spot-smartphone'
      : /motor/i.test(jenis)
        ? 'spot-motor'
        : /emas|perhiasan/i.test(jenis)
          ? 'spot-perhiasan'
          : 'spot-tas-belanja';
