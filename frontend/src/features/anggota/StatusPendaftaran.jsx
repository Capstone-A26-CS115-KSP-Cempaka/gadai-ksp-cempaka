import { Link } from 'react-router-dom';
import { Ban, Check, CircleAlert, Clock, Globe, Info, LogOut, X } from 'lucide-react';
import logo from '@/assets/logo-ksp-cempaka.png';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { formatTanggalJam } from '@/lib/format';
import { ALAMAT_KANTOR, JAM_KANTOR } from '@/lib/kantor';
import { clearSession } from '@/lib/session';
import { cn } from '@/lib/utils';

/**
 * Status pendaftaran untuk akun yang belum aktif: Figma "A03 Menunggu" dan "A03b Ditolak"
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
    ikon: Clock,
    kelasIkon: 'bg-warning/10 text-warning',
  },
  ditolak: {
    judul: 'Pendaftaran belum dapat diterima',
    teks: 'Pengurus menolak pendaftaran Anda dengan alasan di bawah. Anda boleh mendaftar ulang kapan saja.',
    ikon: CircleAlert,
    kelasIkon: 'bg-destructive/10 text-destructive',
  },
  nonaktif: {
    judul: 'Akun Anda dinonaktifkan',
    teks: 'Pengurus menonaktifkan akun Anda, jadi menu portal belum bisa dipakai. Hubungi kantor koperasi untuk mengaktifkan kembali.',
    ikon: Ban,
    kelasIkon: 'bg-destructive/10 text-destructive',
  },
};

/** Tiga langkah pendaftaran; langkah tanpa ikon belum terjadi. */
function Linimasa({ langkah }) {
  return (
    <ol className="w-full text-left">
      {langkah.map(({ judul, ket, ikon: Ikon, kelas }, i) => (
        <li key={judul} className="relative flex gap-4 pb-5 last:pb-0">
          {i < langkah.length - 1 && (
            <span
              className={cn(
                'absolute top-8 left-3.75 h-[calc(100%-32px)] w-0.5',
                i === 0 ? 'bg-success' : 'bg-border',
              )}
              aria-hidden
            />
          )}
          <span
            className={cn(
              'flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold',
              kelas ?? 'bg-muted text-muted-foreground',
            )}
          >
            {Ikon ? <Ikon className="size-4" aria-hidden /> : i + 1}
          </span>
          <span>
            <span className={cn('block font-semibold', !Ikon && 'text-muted-foreground')}>
              {judul}
            </span>
            {ket && <span className="block text-sm text-muted-foreground">{ket}</span>}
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
  const { judul, teks, ikon: Ikon, kelasIkon } = ISI[status];
  const anggota = profil?.anggota;
  const waktu = (nilai) => (nilai ? formatTanggalJam(nilai) : undefined);
  const dikirim = {
    judul: 'Pendaftaran dikirim',
    ket: waktu(anggota?.dibuat_pada),
    ikon: Check,
    kelas: 'bg-success text-white',
  };
  const langkah =
    status === 'menunggu'
      ? [
          dikirim,
          {
            judul: 'Diverifikasi Pengurus',
            ket: 'Biasanya 1 hari kerja',
            ikon: Clock,
            kelas: 'bg-warning text-white',
          },
          { judul: 'Akun aktif', ket: 'Kode anggota dibuat otomatis' },
        ]
      : [
          dikirim,
          {
            judul: 'Ditolak Pengurus',
            ket: waktu(anggota?.diverifikasi_pada),
            ikon: X,
            kelas: 'bg-destructive text-white',
          },
          { judul: 'Daftar ulang', ket: 'Perbaiki data sesuai alasan dari Pengurus' },
        ];

  // Sesi lama dihapus lebih dulu supaya akun hasil daftar ulang masuk dengan sesi baru.
  const daftarUlang = () => {
    clearSession();
    window.location.assign('/daftar');
  };

  return (
    <div className="min-h-dvh bg-muted p-4 md:p-6">
      <header className="flex items-center gap-3 rounded-full bg-background p-2 pl-4">
        <img src={logo} alt="" className="size-8 shrink-0 object-contain" />
        <span className="min-w-0 flex-1 text-sm font-semibold">KSP Cempaka, Portal Anggota</span>
        <span className="hidden truncate text-sm sm:block">{anggota?.nama_sesuai_ktp}</span>
        <Link
          to="/"
          aria-label="Halaman depan"
          className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-3 text-sm font-semibold hover:bg-muted"
        >
          <Globe className="size-4" aria-hidden />{' '}
          <span className="max-sm:hidden">Halaman depan</span>
        </Link>
        <Button variant="ghost" className="rounded-full bg-muted" onClick={onKeluar}>
          <LogOut className="size-4" aria-hidden /> Keluar
        </Button>
      </header>

      <main className="mx-auto mt-8 flex max-w-xl flex-col items-center gap-5 rounded-3xl bg-background p-6 text-center md:mt-16 md:p-10">
        <span className={cn('flex size-16 items-center justify-center rounded-full', kelasIkon)}>
          <Ikon className="size-8" aria-hidden />
        </span>
        <div>
          <h1 className="text-2xl font-bold">{judul}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{teks}</p>
        </div>
        {status !== 'nonaktif' && anggota?.kode_pendaftaran && (
          <p className="rounded-full bg-muted px-4 py-2 text-sm text-muted-foreground">
            Nomor pendaftaran{' '}
            <span className="ml-1 font-bold text-success">{anggota.kode_pendaftaran}</span>
          </p>
        )}

        {status !== 'nonaktif' && <Linimasa langkah={langkah} />}

        {status !== 'ditolak' ? (
          <p className="flex w-full gap-3 rounded-xl bg-blue-50 p-4 text-left text-sm">
            <Info className="size-4 shrink-0 text-blue-600" aria-hidden />
            Butuh bantuan? Datang ke kantor koperasi, {ALAMAT_KANTOR}. {JAM_KANTOR}.
          </p>
        ) : (
          anggota?.alasan_tolak && (
            <div className="w-full rounded-xl bg-destructive/10 p-4 text-left text-sm">
              <p className="font-semibold text-destructive">Alasan dari Pengurus</p>
              <p className="mt-1 wrap-break-word">{anggota.alasan_tolak}</p>
            </div>
          )
        )}

        {galat && (
          <Alert variant="error" className="w-full text-left">
            {galat}
          </Alert>
        )}
        {pesan && <Alert className="w-full text-left">{pesan}</Alert>}

        {status !== 'ditolak' || galat ? (
          <Button
            variant="ghost"
            className="w-full rounded-full bg-muted"
            loading={memuat}
            onClick={onMuatUlang}
          >
            Muat ulang status
          </Button>
        ) : (
          <Button className="w-full rounded-full" onClick={daftarUlang}>
            Daftar Ulang
          </Button>
        )}
      </main>
    </div>
  );
}
