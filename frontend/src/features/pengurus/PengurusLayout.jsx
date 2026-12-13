import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import logo from '@/assets/logo-ksp-cempaka.png';
import { api } from '@/api/axios';
import { ambilProfil } from '@/api/auth';
import { ambilEskalasi } from '@/api/eskalasi';
import { ModalKeluar } from '@/features/anggota/ModalKeluar';
import { cn } from '@/lib/utils';
import { IkonBeranda, IkonKeluar } from './ikon';
import { getPendaftaran } from './verifikasi/api';

/** Nama event window untuk memuat ulang badge tanpa pindah halaman (mis. setelah sesi ditandai selesai). */
export const HITUNG_BERUBAH = 'hitung-berubah';

// Jumlah yang perlu ditindaklanjuti (badge "Count" di Nav Item Pengurus).
const HITUNG = {
  pendaftaran: () => getPendaftaran('menunggu').then((d) => d.length),
  pengajuan: () =>
    api.get('/pengajuan', { params: { status: 'diajukan' } }).then((r) => r.data.pengajuan.length),
  // Sesi yang belum dibalas pengurus.
  eskalasi: () =>
    ambilEskalasi('terbuka').then((d) => d.filter((e) => e.status === 'menunggu').length),
};

/**
 * Kerangka halaman Pengurus & Pemilik: sidebar kiri + topbar (Figma "Komponen Halaman Pengurus" 58:67,
 * "Komponen Halaman Pemilik" 98:3316). Penanggung jawab: Daniel.
 * Judul topbar diisi halaman lewat useJudul. Kotak cari & lonceng di Figma belum dipasang
 * karena fiturnya (pencarian global, notifikasi) belum ada (NFR-13).
 *
 * Halaman tanpa useJudul memakai label menunya sebagai judul topbar, kecuali item `judulSendiri`
 * (halaman yang menulis judulnya sendiri, mis. Analitik milik DS).
 * @param {{ menu: { grup: string, item: { to: string, label: string, ikon: any, hitung?: string, judulSendiri?: boolean }[] }[],
 *   panel?: string, hitung?: Record<string, () => Promise<number>>, akun?: string }} props
 */
export function PengurusLayout({
  menu,
  panel = 'Pengurus',
  hitung: penghitung = HITUNG,
  akun = '/pengurus/akun',
}) {
  const { pathname } = useLocation();
  const [terbuka, setTerbuka] = useState(false);
  const [keluar, setKeluar] = useState(false);
  const [kepala, setKepala] = useState({ judul: '', sub: '', path: '' });
  // Judul diikat ke path supaya halaman tanpa useJudul tidak mewarisi judul halaman sebelumnya.
  const aturKepala = useCallback((k) => setKepala({ ...k, path: pathname }), [pathname]);
  const [profil, setProfil] = useState(null);
  const [jumlah, setJumlah] = useState({});

  useEffect(() => {
    ambilProfil()
      .then(setProfil)
      .catch(() => {}); // chip memakai teks cadangan bila profil gagal dimuat
  }, []);

  // Dimuat ulang tiap pindah halaman (dan saat event HITUNG_BERUBAH) supaya badge ikut berkurang.
  useEffect(() => {
    const muat = () => {
      for (const [kunci, ambil] of Object.entries(penghitung))
        ambil().then(
          (n) => setJumlah((j) => ({ ...j, [kunci]: n })),
          () => {}, // badge disembunyikan bila gagal; halaman tetap bisa dipakai
        );
    };
    muat();
    window.addEventListener(HITUNG_BERUBAH, muat);
    return () => window.removeEventListener(HITUNG_BERUBAH, muat);
  }, [pathname, penghitung]);

  const beranda = menu[0].item[0].to;
  const itemAktif = menu
    .flatMap((g) => g.item)
    .find((m) => m.to !== beranda && pathname.startsWith(m.to));
  const judulMenu = itemAktif?.judulSendiri ? '' : itemAktif?.label;
  const kepalaIni = kepala.path === pathname ? kepala : { judul: judulMenu, sub: '' };
  const nama = profil?.username ?? panel; // pengurus & pemilik belum punya kolom nama lengkap
  const inisial = nama
    .split(/[\s._-]+/)
    .map((k) => k[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const isiSidebar = (
    <>
      <div className="flex items-center gap-3 pb-2 pl-1.5">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-muted p-1.5">
          <img src={logo} alt="Logo KSP Cempaka" className="size-full object-contain" />
        </span>
        <span className="leading-tight">
          <span className="block font-heading text-base font-bold">KSP Cempaka</span>
          <span className="block text-xs font-medium text-[#0b5d2a]">Panel {panel}</span>
        </span>
      </div>
      <nav className="flex-1" aria-label={`Menu ${panel.toLowerCase()}`}>
        {menu.map(({ grup, item }) => (
          <div key={grup}>
            <p className="pt-2.5 pb-1 pl-3.5 text-xs font-semibold tracking-[0.6px] text-muted-foreground uppercase">
              {grup}
            </p>
            {item.map(({ to, label, ikon: Ikon, hitung }) => (
              <NavLink
                key={to}
                to={to}
                end={to === beranda}
                onClick={() => setTerbuka(false)}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-11 items-center gap-2.5 rounded-full pr-2 pl-3 text-sm',
                    isActive
                      ? 'bg-secondary font-semibold text-white'
                      : 'font-medium hover:bg-muted',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Ikon
                      className={cn(
                        'size-5 shrink-0',
                        isActive ? 'text-[#99ff00]' : 'text-[#667085]',
                      )}
                      aria-hidden
                    />
                    <span className="flex-1">{label}</span>
                    {hitung && jumlah[hitung] > 0 && (
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-xs font-semibold',
                          isActive ? 'bg-[#99ff00] text-secondary' : 'bg-destructive text-white',
                        )}
                      >
                        {jumlah[hitung]}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <Link
        to="/"
        className="mt-2 flex min-h-11 items-center gap-2.5 rounded-full pr-2 pl-3 text-sm font-medium hover:bg-muted"
      >
        <IkonBeranda className="size-5" /> Halaman depan
      </Link>
      <button
        type="button"
        onClick={() => {
          setTerbuka(false);
          setKeluar(true); // sesi baru dihapus setelah "Ya, keluar" di modal (konfirmasi kedua)
        }}
        className="flex min-h-11 items-center gap-2.5 rounded-full pr-2 pl-3 text-sm font-medium text-destructive hover:bg-destructive/10"
      >
        <IkonKeluar className="size-5" /> Keluar
      </button>
    </>
  );

  return (
    <div className="min-h-dvh bg-muted lg:flex lg:gap-6 lg:p-6">
      <aside className="sticky top-6 hidden h-[calc(100dvh-3rem)] w-58 shrink-0 flex-col gap-0.5 overflow-y-auto rounded-3xl bg-background px-3 py-4 lg:flex">
        {isiSidebar}
      </aside>

      {terbuka && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setTerbuka(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col gap-0.5 overflow-y-auto bg-background px-3 py-4 shadow-xl">
            <button
              type="button"
              onClick={() => setTerbuka(false)}
              aria-label="Tutup menu"
              className="absolute top-3 right-3 inline-flex size-11 items-center justify-center rounded-full hover:bg-muted"
            >
              <X className="size-5" />
            </button>
            {isiSidebar}
          </aside>
        </div>
      )}

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex min-h-16 items-center gap-3 border-b border-border bg-background px-4 lg:static lg:mb-5 lg:min-h-14 lg:border-0 lg:bg-transparent lg:px-0">
          <button
            type="button"
            onClick={() => setTerbuka(true)}
            aria-label="Buka menu"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted lg:hidden"
          >
            <Menu className="size-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-heading text-xl font-bold tracking-[-0.4px] lg:text-2xl">
              {kepalaIni.judul}
            </h1>
            {kepalaIni.sub && (
              <p className="truncate text-sm text-muted-foreground">{kepalaIni.sub}</p>
            )}
          </div>
          <Link
            to={akun}
            aria-label={`Akun ${nama}`}
            className="flex shrink-0 items-center gap-2.5 rounded-full bg-background p-1 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:pr-4"
          >
            <span className="flex size-10 items-center justify-center rounded-full bg-[#e7f6ec] text-sm font-semibold text-[#0b5d2a]">
              {inisial}
            </span>
            <span className="hidden leading-tight sm:block">
              <span className="block text-sm font-semibold">{nama}</span>
              <span className="block text-xs font-medium text-muted-foreground">{panel}</span>
            </span>
          </Link>
        </header>
        <main className="p-4 lg:p-0">
          <Outlet context={aturKepala} />
        </main>
      </div>
      {keluar && <ModalKeluar onTutup={() => setKeluar(false)} />}
    </div>
  );
}
