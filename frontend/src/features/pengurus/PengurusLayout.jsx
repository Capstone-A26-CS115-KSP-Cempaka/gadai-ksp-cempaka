import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { X } from 'lucide-react';
import logo from '@/assets/logo-ksp-cempaka.png';
import { api } from '@/api/axios';
import { ambilProfil } from '@/api/auth';
import { ambilEskalasi } from '@/api/eskalasi';
import { NavbarMobile } from '@/components/layout/NavbarMobile';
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
 * Di bawah 1024 px: navbar HP (Figma "Navbar Web Mobile"), laci menu dari kanan (Figma "PM Overlay Menu"),
 * dan judul halaman di atas konten. Lonceng di navbar HP Figma juga belum dipasang (NFR-13).
 *
 * Halaman tanpa useJudul memakai label menunya sebagai judul topbar, kecuali item `judulSendiri`
 * (halaman yang menulis judulnya sendiri, mis. Analitik milik DS).
 * @param {{ menu: { grup: string, item: { to: string, label: string, ikon: any, hitung?: string, judulSendiri?: boolean }[] }[],
 *   panel?: string, hitung?: Record<string, () => Promise<number>>, akun?: string,
 *   subAkun?: string }} props subAkun = teks di bawah nama pada laci HP
 */
export function PengurusLayout({
  menu,
  panel = 'Pengurus',
  hitung: penghitung = HITUNG,
  akun = '/pengurus/akun',
  subAkun = `${panel}, lihat akun`,
}) {
  const { pathname } = useLocation();
  const [terbuka, setTerbuka] = useState(false);
  const [keluar, setKeluar] = useState(false);
  const [kepala, setKepala] = useState({ judul: '', sub: '', path: '' });
  // Judul diikat ke path supaya halaman tanpa useJudul tidak mewarisi judul halaman sebelumnya.
  const aturKepala = useCallback((k) => setKepala({ ...k, path: pathname }), [pathname]);
  // Wadah di atas judul HP; halaman mengisinya lewat portal (strip langkah, tombol kembali).
  const [slotAtas, setSlotAtas] = useState(null);
  const konteksOutlet = useMemo(
    () => ({ setKepala: aturKepala, slotAtas }),
    [aturKepala, slotAtas],
  );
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
  const kepalaIni =
    kepala.path === pathname ? kepala : { judul: judulMenu, sub: '', subPonsel: true };
  const nama = profil?.username ?? panel; // pengurus & pemilik belum punya kolom nama lengkap
  const inisial = nama
    .split(/[\s._-]+/)
    .map((k) => k[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  // laci: versi laci HP (Figma PM Overlay Menu, baris 36 px).
  const daftarMenu = (laci) =>
    menu.map(({ grup, item }) => (
      <div key={grup}>
        <p
          className={cn(
            'text-xs font-semibold text-muted-foreground uppercase',
            laci ? 'pt-2 pb-0.5 pl-3' : 'pt-2.5 pb-1 pl-3.5 tracking-[0.6px]',
          )}
        >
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
                'flex items-center gap-2.5 rounded-full pr-2 pl-3 text-sm',
                laci ? 'min-h-9' : 'min-h-11',
                isActive ? 'bg-secondary font-semibold text-white' : 'font-medium hover:bg-muted',
              )
            }
          >
            {({ isActive }) => (
              <>
                <Ikon
                  className={cn('size-5 shrink-0', isActive ? 'text-[#99ff00]' : 'text-[#667085]')}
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
    ));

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
        {daftarMenu(false)}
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
        <div className="fixed inset-0 z-40 bg-[#0d1712]/45 lg:hidden">
          <button
            type="button"
            aria-label="Tutup menu"
            tabIndex={-1}
            className="absolute inset-0 cursor-default"
            onClick={() => setTerbuka(false)}
          />
          {/* Figma "PM Overlay Menu": laci 320 px dari kanan, sudut kiri 28 px. */}
          <aside
            aria-label={`Menu ${panel.toLowerCase()}`}
            className="absolute inset-y-0 right-0 flex w-80 max-w-[calc(100%-3rem)] flex-col gap-0.5 overflow-y-auto rounded-l-[28px] bg-background px-3.5 py-4"
          >
            <div className="flex items-center gap-2.5 pb-2">
              <Link
                to={akun}
                onClick={() => setTerbuka(false)}
                className="flex min-w-0 flex-1 items-center gap-2.5 rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#e7f6ec] text-sm font-semibold text-[#0b5d2a]">
                  {inisial}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm leading-5 font-semibold">{nama}</span>
                  <span className="block truncate text-xs leading-4 font-medium text-muted-foreground">
                    {subAkun}
                  </span>
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setTerbuka(false)}
                aria-label="Tutup menu"
                className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-border"
              >
                <X className="size-4" />
              </button>
            </div>
            <nav className="flex-1">{daftarMenu(true)}</nav>
            <Link
              to="/"
              className="mt-2 flex min-h-9 items-center gap-2.5 rounded-full pr-2 pl-3 text-sm font-medium hover:bg-muted"
            >
              <IkonBeranda className="size-5 text-muted-foreground" /> Halaman depan
            </Link>
            <button
              type="button"
              onClick={() => {
                setTerbuka(false);
                setKeluar(true);
              }}
              className="flex min-h-9 items-center gap-2.5 rounded-full pr-2 pl-3 text-sm font-medium text-destructive hover:bg-destructive/10"
            >
              <IkonKeluar className="size-5" /> Keluar
            </button>
          </aside>
        </div>
      )}

      <NavbarMobile
        sub={`Panel ${panel}`}
        beranda={beranda}
        onMenu={() => setTerbuka(true)}
        className="lg:hidden"
      />

      <div className="min-w-0 flex-1">
        <header className="mb-5 hidden min-h-14 items-center gap-3 lg:flex">
          <div className="min-w-0 flex-1">
            <h1 className="truncate font-heading text-2xl font-bold tracking-[-0.4px]">
              {kepalaIni.judul}
            </h1>
            {kepalaIni.sub && (
              <p className="truncate text-sm text-muted-foreground">{kepalaIni.sub}</p>
            )}
          </div>
          <Link
            to={akun}
            aria-label={`Akun ${nama}`}
            className="flex shrink-0 items-center gap-2.5 rounded-full bg-background p-1 pr-4 hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span className="flex size-10 items-center justify-center rounded-full bg-[#e7f6ec] text-sm font-semibold text-[#0b5d2a]">
              {inisial}
            </span>
            <span className="leading-tight">
              <span className="block text-sm font-semibold">{nama}</span>
              <span className="block text-xs font-medium text-muted-foreground">{panel}</span>
            </span>
          </Link>
        </header>
        <main className="px-4 pt-5 pb-7 lg:p-0">
          {/* Judul HP (Figma Mobile/H1 22/28); slot di atasnya diisi strip langkah / tombol kembali. */}
          <div className="mb-4 space-y-4 lg:hidden">
            <div ref={setSlotAtas} className="empty:hidden" />
            {kepalaIni.judul && (
              <div className="space-y-0.5">
                <h1 className="font-heading text-[22px] leading-7 font-bold wrap-break-word">
                  {kepalaIni.judul}
                </h1>
                {kepalaIni.sub && kepalaIni.subPonsel !== false && (
                  <p className="text-sm leading-5 text-muted-foreground">{kepalaIni.sub}</p>
                )}
              </div>
            )}
          </div>
          <Outlet context={konteksOutlet} />
        </main>
      </div>
      {keluar && <ModalKeluar onTutup={() => setKeluar(false)} />}
    </div>
  );
}
