import { Check, Clock, Info, LogOut, X } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Merek } from '@/components/layout/Merek';
import { NavbarMobile, PilBantuan } from '@/components/layout/NavbarMobile';
import { formatTanggalJam } from '@/lib/format';
import { ALAMAT_KANTOR, JAM_KANTOR } from '@/lib/kantor';
import { clearSession } from '@/lib/session';
import { cn } from '@/lib/utils';
import { Hero } from './Ilustrasi';

/**
 * Status pendaftaran untuk akun yang belum aktif: Figma SA-06 Menunggu dan SA-07 Ditolak
 * (FR-41, FR-42, BR-14). Modul: anggota · Penanggung jawab: Hafizh
 * Ditampilkan AnggotaLayout menggantikan portal, jadi menu gadai belum terlihat.
 * Akun yang dinonaktifkan Pengurus (BR-14) memakai layar yang sama tanpa linimasa pendaftaran.
 *
 * TODO(menunggu Atfal): dibuat_pada & diverifikasi_pada belum dikirim GET /auth/saya;
 * jamnya tampil otomatis setelah kedua kolom itu ada.
 */

const ISI = {
  menunggu: {
    judul: 'Pendaftaran sedang diverifikasi',
    teks: 'Pengurus sedang mencocokkan data dan foto KTP Anda. Menu portal terbuka setelah pendaftaran diterima.',
    hero: 'hero-menunggu-daftar',
    lencana: ['Menunggu verifikasi', 'bg-[#e8f0fe] text-[#2563eb]'],
  },
  ditolak: {
    judul: 'Pendaftaran belum dapat diterima',
    teks: 'Anda boleh mendaftar ulang kapan saja.',
    hero: 'hero-ditolak-daftar',
    lencana: ['Ditolak', 'bg-destructive/10 text-destructive'],
  },
  nonaktif: {
    judul: 'Akun Anda dinonaktifkan',
    teks: 'Pengurus menonaktifkan akun Anda, jadi menu portal belum bisa dipakai. Hubungi kantor koperasi untuk mengaktifkan kembali.',
    hero: 'hero-ditolak-daftar',
    lencana: ['Nonaktif', 'bg-destructive/10 text-destructive'],
  },
};

const NADA = {
  sukses: 'bg-success/10 text-success',
  info: 'bg-[#e8f0fe] text-[#2563eb]',
  bahaya: 'bg-destructive/10 text-destructive',
};

/** Linimasa pendaftaran: ikon dalam lingkaran lembut, judul, keterangan. */
function Linimasa({ langkah }) {
  return (
    <ol className="w-full space-y-3 text-left">
      {langkah.map(({ judul, ket, ikon: Ikon, nada, redup }) => (
        <li key={judul} className="flex items-center gap-3.5">
          <span
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-full',
              NADA[nada],
            )}
          >
            <Ikon className="size-4" strokeWidth={2.5} aria-hidden />
          </span>
          <span>
            <span className={cn('block text-sm font-semibold', redup && 'text-muted-foreground')}>
              {judul}
            </span>
            {ket && <span className="block text-xs text-muted-foreground">{ket}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}

/**
 * @param {{ status: 'menunggu'|'ditolak'|'nonaktif', profil: object|null, memuat: boolean, pesan: string|null,
 *   galat: string|null, onMuatUlang: () => void, onKeluar: () => void }} props
 *   profil dari GET /auth/saya; null selama belum termuat.
 */
export function StatusPendaftaran({ status, profil, memuat, pesan, galat, onMuatUlang, onKeluar }) {
  const { judul, teks, hero, lencana } = ISI[status];
  const anggota = profil?.anggota;
  const waktu = (nilai) => (nilai ? formatTanggalJam(nilai) : undefined);
  const dikirim = {
    judul: 'Pendaftaran dikirim',
    ket: waktu(anggota?.dibuat_pada),
    ikon: Check,
    nada: 'sukses',
  };
  const langkah =
    status === 'menunggu'
      ? [
          dikirim,
          {
            judul: 'Diverifikasi Pengurus',
            ket: 'Biasanya 1 hari kerja',
            ikon: Clock,
            nada: 'info',
          },
          {
            judul: 'Akun aktif',
            ket: 'Kode anggota dibuat otomatis',
            ikon: Clock,
            nada: 'info',
            redup: true,
          },
        ]
      : [
          dikirim,
          {
            judul: 'Ditolak Pengurus',
            ket: waktu(anggota?.diverifikasi_pada),
            ikon: X,
            nada: 'bahaya',
          },
        ];

  // Sesi lama dihapus lebih dulu supaya akun hasil daftar ulang masuk dengan sesi baru.
  const daftarUlang = () => {
    clearSession();
    window.location.assign('/daftar');
  };

  return (
    <div className="min-h-dvh bg-muted sm:px-10 sm:py-6">
      <NavbarMobile sub="Calon anggota" className="sm:hidden">
        <PilBantuan />
        <button
          type="button"
          onClick={onKeluar}
          aria-label="Keluar"
          className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-muted hover:bg-border"
        >
          <LogOut className="size-4" aria-hidden />
        </button>
      </NavbarMobile>
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-4xl bg-background py-2 pr-3 pl-4 max-sm:hidden sm:pl-6">
        <Merek subjudul="Portal Anggota" terang />
        <div className="flex items-center gap-3">
          <span className="hidden truncate text-sm font-semibold sm:block">
            {anggota?.nama_sesuai_ktp}
          </span>
          <Button variant="ghost" className="rounded-full bg-muted" onClick={onKeluar}>
            <LogOut className="size-4" aria-hidden /> Keluar
          </Button>
        </div>
      </header>

      <main className="mx-auto mt-6 flex max-w-140 flex-col gap-4 rounded-3xl bg-background p-5 max-sm:mx-4 max-sm:mt-5 max-sm:mb-7 max-sm:px-4 max-sm:py-6 sm:p-7">
        <Hero nama={hero} className="max-w-full object-contain" />
        <span
          className={cn(
            'inline-flex w-fit items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold',
            lencana[1],
          )}
        >
          <span className="size-1.5 rounded-full bg-current" aria-hidden />
          {lencana[0]}
        </span>
        <div>
          <h1 className="text-xl font-bold max-sm:text-lg max-sm:leading-6">{judul}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{teks}</p>
        </div>
        {status !== 'nonaktif' && anggota?.kode_pendaftaran && (
          <p
            className={cn(
              'flex justify-between gap-4 text-sm',
              status === 'menunggu' && 'border-b border-border pb-4',
            )}
          >
            <span className="text-muted-foreground">Nomor pendaftaran</span>
            <span className="font-heading font-bold">{anggota.kode_pendaftaran}</span>
          </p>
        )}
        {status === 'ditolak' && anggota?.alasan_tolak && (
          <div className="rounded-2xl bg-destructive/10 p-4 text-sm">
            <p className="text-xs text-destructive">Alasan dari Pengurus</p>
            <p className="mt-1 font-semibold wrap-break-word">{anggota.alasan_tolak}</p>
          </div>
        )}

        {status !== 'nonaktif' && <Linimasa langkah={langkah} />}

        {status === 'nonaktif' && (
          <p className="flex gap-3 rounded-2xl bg-[#e8f0fe] p-4 text-sm">
            <Info className="mt-0.5 size-4 shrink-0 text-[#2563eb]" aria-hidden />
            Datang ke kantor koperasi, {ALAMAT_KANTOR}. {JAM_KANTOR}.
          </p>
        )}

        {galat && <Alert variant="error">{galat}</Alert>}
        {pesan && <Alert>{pesan}</Alert>}

        {status !== 'ditolak' || galat ? (
          <Button
            variant="ghost"
            className="min-h-12 w-full rounded-full bg-muted"
            loading={memuat}
            onClick={onMuatUlang}
          >
            Muat ulang status
          </Button>
        ) : (
          <Button className="min-h-12 w-full rounded-full" onClick={daftarUlang}>
            Daftar ulang
          </Button>
        )}
      </main>
    </div>
  );
}
