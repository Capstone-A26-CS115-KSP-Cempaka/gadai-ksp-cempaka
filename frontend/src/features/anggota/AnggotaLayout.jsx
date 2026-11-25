import { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { Clock, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { ambilProfil } from '@/api/auth';
import { Merek } from '@/components/layout/Merek';
import { ALAMAT_KANTOR, JAM_KANTOR } from '@/lib/kantor';
import { cn } from '@/lib/utils';
import { StatusPendaftaran } from './StatusPendaftaran';

/**
 * Kerangka halaman peran Anggota: sidebar kiri + topbar (Figma "Komponen Halaman Anggota").
 * Modul: anggota · Penanggung jawab: Hafizh
 * Khusus anggota; layout pengurus & pemilik tetap memakai AppLayout.
 * Akun menunggu/ditolak melihat StatusPendaftaran, bukan portal (A03, A03b).
 * Di ponsel sidebar menjadi laci (drawer) yang dibuka dari tombol menu.
 *
 * @param {{ menu: { grup: string, item: { to: string, label: string, ikon: any }[] }[] }} props
 *   Tambahkan item HANYA bila halamannya sudah berfungsi (NFR-13).
 */
export function AnggotaLayout({ menu }) {
  const { sesi, logout } = useAuth();
  const [terbuka, setTerbuka] = useState(false);
  const [kepala, setKepala] = useState({ judul: '', sub: '' }); // diisi halaman lewat useJudul
  const [profil, setProfil] = useState(null);
  const [galatProfil, setGalatProfil] = useState(null);
  const [memuat, setMemuat] = useState(false);
  const [pesan, setPesan] = useState(null);
  // Nama, kode, dan status terbaru dari GET /auth/saya; sesi login hanya berisi token & peran.
  // Gagal muat tidak menghalangi portal: chip memakai teks cadangan, status memakai sesi login.
  const muatProfil = useCallback(
    () =>
      ambilProfil().then(
        (data) => {
          setProfil(data);
          setGalatProfil(null);
          return data;
        },
        (err) => setGalatProfil(err.message),
      ),
    [],
  );
  useEffect(() => {
    muatProfil();
  }, [muatProfil]);

  const muatUlangStatus = async () => {
    setMemuat(true);
    setPesan(null);
    const data = await muatProfil();
    if (data?.status_akun === 'menunggu') setPesan('Pendaftaran Anda masih menunggu verifikasi.');
    setMemuat(false);
  };

  const nama = profil?.anggota?.nama_sesuai_ktp ?? profil?.username ?? 'Anggota';
  const kodeAnggota = profil?.anggota?.kode_anggota;
  const statusAkun = profil?.status_akun ?? sesi?.status_akun;
  if (statusAkun === 'menunggu' || statusAkun === 'ditolak') {
    return (
      <StatusPendaftaran
        status={statusAkun}
        profil={profil}
        memuat={memuat}
        pesan={pesan}
        galat={galatProfil}
        onMuatUlang={muatUlangStatus}
        onKeluar={logout}
      />
    );
  }
  const inisial = nama
    .split(/\s+/)
    .map((k) => k[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const isiSidebar = (
    <>
      <Merek subjudul="Portal Anggota" terang />
      <nav className="mt-6 flex-1 space-y-5" aria-label="Menu anggota">
        {menu.map(({ grup, item }) => (
          <div key={grup}>
            <p className="px-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {grup}
            </p>
            <div className="mt-2 space-y-1">
              {item
                .filter((m) => !m.hanyaAktif || statusAkun === 'aktif')
                .map(({ to, label, ikon: Ikon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={to === '/anggota'}
                    onClick={() => setTerbuka(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium',
                        isActive ? 'bg-secondary text-white' : 'hover:bg-muted',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Ikon
                          className={cn('size-5', isActive ? 'text-primary' : 'text-foreground')}
                          aria-hidden
                        />
                        {label}
                      </>
                    )}
                  </NavLink>
                ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="mt-6 rounded-xl bg-secondary p-4 text-sm text-white">
        <p className="flex items-center gap-2 font-semibold text-primary">
          <Clock className="size-4" aria-hidden /> Kantor koperasi
        </p>
        <p className="mt-1 text-white/85">
          {ALAMAT_KANTOR} · {JAM_KANTOR}. Bayar bunga & tebus di kantor atau via transfer.
        </p>
      </div>
      <button
        type="button"
        onClick={logout}
        className="mt-4 flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-destructive hover:bg-destructive/10"
      >
        <LogOut className="size-5" aria-hidden /> Keluar
      </button>
    </>
  );

  return (
    <div className="min-h-dvh bg-muted lg:flex lg:gap-4 lg:p-4">
      <aside className="sticky top-4 hidden h-[calc(100dvh-2rem)] w-58 shrink-0 flex-col overflow-y-auto rounded-2xl bg-background p-4 lg:flex">
        {isiSidebar}
      </aside>

      {terbuka && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => setTerbuka(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col overflow-y-auto bg-background p-4 shadow-xl">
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
        <header className="sticky top-0 z-30 flex min-h-16 items-center gap-3 border-b border-border bg-background px-4 lg:static lg:mb-4 lg:border-0 lg:bg-transparent lg:px-1">
          <button
            type="button"
            onClick={() => setTerbuka(true)}
            aria-label="Buka menu"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted lg:hidden"
          >
            <Menu className="size-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-bold lg:text-2xl">{kepala.judul}</h1>
            {kepala.sub && (
              <p className="text-xs text-muted-foreground lg:truncate lg:text-sm">{kepala.sub}</p>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-3 rounded-full bg-background p-1 lg:pr-4">
            <span className="flex size-10 items-center justify-center rounded-full bg-success/10 font-heading text-sm font-bold text-success">
              {inisial}
            </span>
            <span className="hidden text-sm leading-tight sm:block">
              <span className="block font-semibold">{nama}</span>
              <span className="block text-xs text-muted-foreground">
                Anggota{kodeAnggota ? ` · ${kodeAnggota}` : ''}
              </span>
            </span>
          </div>
        </header>
        <main className="p-4 lg:p-0">
          <Outlet context={setKepala} />
        </main>
      </div>
    </div>
  );
}
