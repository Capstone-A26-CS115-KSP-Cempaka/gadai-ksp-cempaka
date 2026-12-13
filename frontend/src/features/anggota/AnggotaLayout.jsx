import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Clock, X } from 'lucide-react';
import { useAuth } from '@/features/auth/AuthContext';
import { ambilProfil } from '@/api/auth';
import { ambilPengajuanSaya } from '@/api/pengajuan';
import { ChipProfil } from '@/components/layout/ChipProfil';
import { Merek } from '@/components/layout/Merek';
import { NavbarMobile } from '@/components/layout/NavbarMobile';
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
 * Di bawah 1024 px: navbar HP (Figma "Navbar Web Mobile"), laci menu dari kanan (Figma "MW Overlay Menu"),
 * dan judul halaman di atas konten.
 *
 * @param {{ menu: { grup: string, item: { to: string, label: string, ikon: any, lencana?: 'notifikasi'|'pengajuan' }[] }[] }} props
 *   `lencana`: angka merah di menu itu, notifikasi belum dibaca atau pengajuan Diterima (perlu datang ke kantor).
 *   Tambahkan item HANYA bila halamannya sudah berfungsi (NFR-13).
 */
export function AnggotaLayout({ menu }) {
  const { sesi } = useAuth();
  const [terbuka, setTerbuka] = useState(false);
  const [keluar, setKeluar] = useState(false);
  const [kepala, setKepala] = useState({ judul: '', sub: '', subPonsel: true }); // diisi halaman lewat useJudul
  // Wadah di atas judul HP; halaman mengisinya lewat portal (strip langkah, tombol kembali).
  const [slotAtas, setSlotAtas] = useState(null);
  const konteksOutlet = useMemo(() => ({ setKepala, slotAtas }), [slotAtas]);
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
  const inisial = nama
    .split(/\s+/)
    .map((k) => k[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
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
  const daftarMenu = (laci) =>
    menu.map(({ grup, item }) => (
      <div key={grup}>
        <p
          className={cn(
            'px-3 text-xs font-semibold text-muted-foreground uppercase',
            laci ? 'pt-2.5 pb-0.5' : 'tracking-wide',
          )}
        >
          {grup}
        </p>
        <div className={laci ? 'mt-1.5 space-y-1.5' : 'mt-1 space-y-0.5'}>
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
                    'flex min-h-11 items-center gap-2.5 rounded-full pr-2 pl-3 text-sm font-medium',
                    !laci && 'lg:min-h-9',
                    isActive ? 'bg-secondary font-semibold text-white' : 'hover:bg-muted',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <Ikon
                      className={cn('size-5', isActive ? 'text-primary' : 'text-muted-foreground')}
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
    ));

  const isiSidebar = (
    <>
      <Merek subjudul="Portal Anggota" terang />
      <nav className="mt-6 flex-1 space-y-4" aria-label="Menu anggota">
        {daftarMenu(false)}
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
        <div className="fixed inset-0 z-40 bg-[#0d1712]/45 lg:hidden">
          <button
            type="button"
            aria-label="Tutup menu"
            tabIndex={-1}
            className="absolute inset-0 cursor-default"
            onClick={() => setTerbuka(false)}
          />
          {/* Figma "MW Overlay Menu": laci 320 px dari kanan, sudut kiri 28 px. */}
          <aside
            aria-label="Menu anggota"
            className="absolute inset-y-0 right-0 flex w-80 max-w-[calc(100%-3rem)] flex-col gap-1.5 overflow-y-auto rounded-l-[28px] bg-background px-4 pt-5 pb-6"
          >
            <div className="flex items-center gap-2.5 pb-2.5">
              <Link
                to="/anggota/profil"
                onClick={() => setTerbuka(false)}
                className="flex min-w-0 flex-1 items-center gap-2.5 rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#e7f6ec] text-sm font-semibold text-[#0b5d2a]">
                  {inisial}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm leading-5 font-semibold">{nama}</span>
                  <span className="block truncate text-xs leading-4 font-medium text-muted-foreground">
                    {kodeAnggota ? `${kodeAnggota}, lihat profil` : 'Lihat profil'}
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
            {statusAkun === 'aktif' && (
              <Link
                to="/anggota/ajukan"
                onClick={() => setTerbuka(false)}
                className="inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground hover:brightness-95"
              >
                + Ajukan gadai
              </Link>
            )}
            <nav className="flex-1">{daftarMenu(true)}</nav>
            <div className="mt-4 rounded-2xl bg-secondary p-3 text-xs leading-4 font-medium text-white/80">
              <p className="flex items-center gap-1.5 font-semibold text-[#99ff00]">
                <Clock className="size-3.5" aria-hidden /> Kantor koperasi
              </p>
              <p className="mt-1">{ALAMAT_KANTOR}</p>
              <p className="mt-0.5">{JAM_KANTOR.replace('–', '⁠–⁠')}.</p>
            </div>
            <Link
              to="/"
              className="flex min-h-9 items-center gap-2.5 rounded-full pr-2 pl-3 text-sm font-medium hover:bg-muted"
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
        sub="Portal Anggota"
        beranda="/anggota"
        notifikasi={{ to: '/anggota/notifikasi', belumDibaca }}
        onMenu={() => setTerbuka(true)}
        className="lg:hidden"
      />

      <div className="min-w-0 flex-1">
        <header className="mb-4 hidden min-h-16 items-center gap-3 px-1 lg:flex">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-2xl leading-tight font-bold">{kepala.judul}</h1>
            {kepala.sub && (
              <p className="line-clamp-2 text-sm text-muted-foreground">{kepala.sub}</p>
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
        <main className="px-4 pt-5 pb-7 lg:p-0">
          {/* Judul HP (Figma Mobile/H1 22/28); slot di atasnya diisi strip langkah / tombol kembali. */}
          <div className="mb-4 space-y-4 lg:hidden">
            <div ref={setSlotAtas} className="empty:hidden" />
            {kepala.judul && (
              <div className="space-y-0.5">
                <h1 className="font-heading text-[22px] leading-7 font-bold wrap-break-word">
                  {kepala.judul}
                </h1>
                {kepala.sub && kepala.subPonsel && (
                  <p className="text-sm leading-5 text-muted-foreground">{kepala.sub}</p>
                )}
              </div>
            )}
          </div>
          <NotifikasiContext.Provider value={notifikasi}>
            <Outlet context={konteksOutlet} />
          </NotifikasiContext.Provider>
        </main>
      </div>
      {keluar && <ModalKeluar onTutup={() => setKeluar(false)} />}
    </div>
  );
}
