import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { Bell, Clock, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { ambilProfil } from '@/api/auth';
import { Merek } from '@/components/layout/Merek';
import { ALAMAT_KANTOR, JAM_KANTOR } from '@/lib/kantor';
import { cn } from '@/lib/utils';
import { NotifikasiContext, useMuatNotifikasi } from './notifikasi/useNotifikasi';
import { ModalKeluar } from './ModalKeluar';
import { StatusPendaftaran } from './StatusPendaftaran';

/**
 * Kerangka halaman peran Anggota: sidebar kiri + topbar (Figma "Komponen Halaman Anggota").
 * Modul: anggota · Penanggung jawab: Hafizh
 * Khusus anggota; layout pengurus & pemilik tetap memakai AppLayout.
 * Akun menunggu/ditolak melihat StatusPendaftaran, bukan portal (A03, A03b).
 * Di ponsel sidebar menjadi laci (drawer) yang dibuka dari tombol menu.
 *
 * @param {{ menu: { grup: string, item: { to: string, label: string, ikon: any, lencana?: boolean }[] }[] }} props
 *   `lencana` menampilkan jumlah notifikasi belum dibaca di menu itu.
 *   Tambahkan item HANYA bila halamannya sudah berfungsi (NFR-13).
 */
export function AnggotaLayout({ menu }) {
  const { sesi } = useAuth();
  const [terbuka, setTerbuka] = useState(false);
  const [keluar, setKeluar] = useState(false);
  const [kepala, setKepala] = useState({ judul: '', sub: '' }); // diisi halaman lewat useJudul
  const [profil, setProfil] = useState(null);
  const [galatProfil, setGalatProfil] = useState(null);
  const [memuat, setMemuat] = useState(false);
  const [pesan, setPesan] = useState(null);
  const notifikasi = useMuatNotifikasi();
  const { belumDibaca } = notifikasi;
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
      <>
        <StatusPendaftaran
          status={statusAkun}
          profil={profil}
          memuat={memuat}
          pesan={pesan}
          galat={galatProfil}
          onMuatUlang={muatUlangStatus}
          onKeluar={() => setKeluar(true)}
        />
        {keluar && <ModalKeluar onTutup={() => setKeluar(false)} />}
      </>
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
                .map(({ to, label, ikon: Ikon, lencana }) => (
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
                        <span className="flex-1">{label}</span>
                        {lencana && belumDibaca > 0 && (
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-xs font-semibold',
                              isActive ? 'bg-primary text-secondary' : 'bg-destructive text-white',
                            )}
                          >
                            {belumDibaca}
                          </span>
                        )}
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
        onClick={() => {
          setTerbuka(false);
          setKeluar(true);
        }}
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
        <header className="sticky top-0 z-30 flex min-h-16 items-center gap-1 border-b border-border bg-background px-2 py-1 sm:gap-3 sm:px-4 lg:static lg:gap-3 lg:mb-4 lg:border-0 lg:bg-transparent lg:px-1">
          <button
            type="button"
            onClick={() => setTerbuka(true)}
            aria-label="Buka menu"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted lg:hidden"
          >
            <Menu className="size-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="text-lg leading-tight font-bold sm:text-xl lg:truncate lg:text-2xl">
              {kepala.judul}
            </h1>
            {kepala.sub && (
              <p className="line-clamp-2 text-xs text-muted-foreground lg:text-sm">{kepala.sub}</p>
            )}
          </div>
          <Link
            to="/anggota/notifikasi"
            aria-label={belumDibaca ? `Notifikasi, ${belumDibaca} belum dibaca` : 'Notifikasi'}
            className="relative inline-flex size-11 shrink-0 items-center justify-center rounded-full bg-background hover:bg-muted"
          >
            <Bell className="size-5" aria-hidden />
            {belumDibaca > 0 && (
              <span
                aria-hidden
                className="absolute top-0.5 right-0 min-w-5 rounded-full bg-destructive px-1 text-center text-xs leading-5 font-semibold text-white"
              >
                {belumDibaca > 99 ? '99+' : belumDibaca}
              </span>
            )}
          </Link>
          <Link
            to="/anggota/profil"
            aria-label={`Profil ${nama}`}
            className="flex shrink-0 items-center gap-3 rounded-full bg-background p-1 hover:bg-muted lg:pr-4"
          >
            <span className="flex size-10 items-center justify-center rounded-full bg-success/10 font-heading text-sm font-bold text-success">
              {inisial}
            </span>
            <span className="hidden text-sm leading-tight sm:block">
              <span className="block font-semibold">{nama}</span>
              <span className="block text-xs text-muted-foreground">
                Anggota{kodeAnggota ? ` · ${kodeAnggota}` : ''}
              </span>
            </span>
          </Link>
        </header>
        <main className="p-4 lg:p-0">
          <NotifikasiContext.Provider value={notifikasi}>
            <Outlet context={setKepala} />
          </NotifikasiContext.Provider>
        </main>
      </div>
      {keluar && <ModalKeluar onTutup={() => setKeluar(false)} />}
    </div>
  );
}
