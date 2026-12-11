import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Clock, Menu, X } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { ambilProfil } from '@/api/auth';
import { ambilPengajuanSaya } from '@/api/pengajuan';
import { ChipProfil } from '@/components/layout/ChipProfil';
import { Merek } from '@/components/layout/Merek';
import { ALAMAT_KANTOR, JAM_KANTOR } from '@/lib/kantor';
import { cn } from '@/lib/utils';
import { IkonBeranda, IkonKeluar, IkonLonceng } from '@/features/pengurus/ikon';
import { NotifikasiContext, useMuatNotifikasi } from './notifikasi/useNotifikasi';
import { ModalKeluar } from './ModalKeluar';
import { StatusPendaftaran } from './StatusPendaftaran';

/**
 * Kerangka halaman peran Anggota: sidebar kiri + topbar (Figma "Komponen Halaman Anggota").
 * Modul: anggota · Penanggung jawab: Hafizh
 * Khusus anggota; layout pengurus & pemilik tetap memakai AppLayout.
 * Akun menunggu/ditolak/nonaktif melihat StatusPendaftaran, bukan portal (A03, A03b, BR-14).
 * Di ponsel sidebar menjadi laci (drawer) yang dibuka dari tombol menu.
 *
 * @param {{ menu: { grup: string, item: { to: string, label: string, ikon: any, lencana?: 'notifikasi'|'pengajuan' }[] }[] }} props
 *   `lencana`: angka merah di menu itu, notifikasi belum dibaca atau pengajuan Diterima (perlu datang ke kantor).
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
  const { pathname } = useLocation();
  const [perluDatang, setPerluDatang] = useState(0);
  // Dimuat ulang tiap pindah halaman supaya ikut berubah setelah batal/ajukan; gagal = lencana tidak tampil.
  useEffect(() => {
    ambilPengajuanSaya().then(
      (d) => setPerluDatang(d.pengajuan.filter((p) => p.status === 'diterima').length),
      () => {},
    );
  }, [pathname]);
  const jumlahLencana = { notifikasi: belumDibaca, pengajuan: perluDatang };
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
    if (data?.status_akun === 'nonaktif') setPesan('Akun Anda masih nonaktif.');
    setMemuat(false);
  };

  const nama = profil?.anggota?.nama_sesuai_ktp ?? profil?.username ?? 'Anggota';
  const kodeAnggota = profil?.anggota?.kode_anggota;
  const statusAkun = profil?.status_akun ?? sesi?.status_akun;
  if (['menunggu', 'ditolak', 'nonaktif'].includes(statusAkun)) {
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
  const isiSidebar = (
    <>
      <Merek subjudul="Portal Anggota" terang />
      <nav className="mt-6 flex-1 space-y-4" aria-label="Menu anggota">
        {menu.map(({ grup, item }) => (
          <div key={grup}>
            <p className="px-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              {grup}
            </p>
            <div className="mt-1 space-y-0.5">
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
                        'flex min-h-11 items-center gap-2.5 rounded-full pr-2 pl-3 text-sm font-medium lg:min-h-9',
                        isActive ? 'bg-secondary font-semibold text-white' : 'hover:bg-muted',
                      )
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Ikon
                          className={cn(
                            'size-5',
                            isActive ? 'text-primary' : 'text-muted-foreground',
                          )}
                          aria-hidden
                        />
                        <span className="flex-1">{label}</span>
                        {jumlahLencana[lencana] > 0 && (
                          <span
                            className={cn(
                              'rounded-full px-2 py-0.5 text-xs font-semibold',
                              isActive ? 'bg-primary text-secondary' : 'bg-destructive text-white',
                            )}
                          >
                            {jumlahLencana[lencana] > 99 ? '99+' : jumlahLencana[lencana]}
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
      <div className="mt-6 rounded-2xl bg-secondary p-3.5 text-xs text-white">
        <p className="flex items-center gap-2 font-semibold text-primary">
          <Clock className="size-4" aria-hidden /> Kantor koperasi
        </p>
        {/* Word joiner di sekitar "–" supaya "07.00–19.00" tidak terpotong ke dua baris. */}
        <p className="mt-2 font-medium text-balance">{JAM_KANTOR.replace('–', '⁠–⁠')}.</p>
        <p className="mt-1 leading-relaxed text-balance text-white/75">{ALAMAT_KANTOR}</p>
      </div>
      <Link
        to="/"
        className="mt-2 flex min-h-11 items-center gap-2.5 rounded-full px-3 text-sm font-medium hover:bg-muted lg:min-h-9"
      >
        <IkonBeranda className="size-5" /> Halaman depan
      </Link>
      <button
        type="button"
        onClick={() => {
          setTerbuka(false);
          setKeluar(true);
        }}
        className="flex min-h-11 items-center gap-2.5 rounded-full px-3 text-sm font-medium text-destructive hover:bg-destructive/10 lg:min-h-9"
      >
        <IkonKeluar className="size-5" /> Keluar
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
            <IkonLonceng className="size-5 text-foreground" />
            {/* Figma: titik merah saja; jumlahnya ada di menu Notifikasi & aria-label. */}
            {belumDibaca > 0 && (
              <span
                aria-hidden
                className="absolute top-2.5 right-3 size-2 rounded-full bg-destructive ring-2 ring-background"
              />
            )}
          </Link>
          <ChipProfil
            to="/anggota/profil"
            nama={nama}
            sub={`Anggota${kodeAnggota ? `, ${kodeAnggota}` : ''}`}
          />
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
