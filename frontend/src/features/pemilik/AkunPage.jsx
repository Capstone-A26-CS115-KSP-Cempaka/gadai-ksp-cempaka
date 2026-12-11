import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { api } from '@/api/axios';
import { ambilProfil } from '@/api/auth';
import { Alert } from '@/components/ui/alert';
import { ModalKeluar } from '@/features/anggota/ModalKeluar';
import { FormKataSandi } from '@/features/anggota/ProfilPage';
import { useJudul } from '@/features/anggota/useJudul';
import {
  IkonAnalitik,
  IkonBeranda,
  IkonKeluar,
  IkonMasterData,
  IkonPemantauan,
} from '@/features/pengurus/ikon';
import { JejakAudit } from '@/features/pengurus/akun/JejakAudit';
import { kartu } from '@/features/pengurus/verifikasi/gaya';
import { formatTanggalJam } from '@/lib/format';

// Panduan (Figma P12) hanya untuk halaman yang sudah ada; jejak audit tampil di bawah halaman ini.
const PANDUAN = [
  ['/pemilik', IkonBeranda, 'Membaca Beranda', 'Arti kartu ringkasan & sorotan risiko'],
  [
    '/pemilik/analitik',
    IkonAnalitik,
    'Memahami Analitik Usaha',
    'Cara membaca tren, komposisi, dan konsistensi taksiran',
  ],
  [
    '/pemilik/transaksi?tab=pemantauan',
    IkonPemantauan,
    'Pemantauan risiko',
    'Arti penanda menunggak, batas lelang, siap lelang',
  ],
  [
    '/pemilik/ketentuan',
    IkonMasterData,
    'Ketentuan gadai',
    'Katalog, parameter, dan ambang peringatan yang berlaku',
  ],
];

/** Akun Pemilik (Figma "P12 Akun — Pemilik" 101:4873): profil, kata sandi, panduan, keluar. */
export function AkunPage() {
  useJudul('Akun', 'Profil, keamanan, bantuan, dan jejak audit');
  const [profil, setProfil] = useState(null);
  const [galat, setGalat] = useState(null);
  const [login, setLogin] = useState(undefined);
  const [keluar, setKeluar] = useState(false);

  useEffect(() => {
    ambilProfil().then(setProfil, (err) => setGalat(err.message));
    api.get('/jejak-audit').then(
      (r) => setLogin(r.data.data.login_terakhir),
      () => setLogin(null),
    );
  }, []);

  const nama = profil?.username ?? '';
  const inisial = nama
    .split(/[\s._-]+/)
    .map((k) => k[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)] lg:items-start">
      <div className="flex flex-col gap-4">
        <section className={`${kartu} space-y-3`} aria-label="Profil">
          {galat && <Alert variant="error">{galat}</Alert>}
          {!profil && !galat && <p className="text-sm text-muted-foreground">Memuat akun…</p>}
          {profil && (
            <>
              <div className="flex items-center gap-3">
                <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-[#e7f6ec] font-heading font-bold text-[#0b5d2a]">
                  {inisial}
                </span>
                <div className="min-w-0 space-y-1">
                  <p className="font-heading font-bold wrap-break-word text-[#101828]">{nama}</p>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-secondary py-1 pr-3 pl-2.5 text-xs font-semibold text-white">
                    <span className="size-1.5 rounded-full bg-[#99ff00]" aria-hidden /> Pemilik
                  </span>
                </div>
              </div>
              <dl className="space-y-3 text-sm">
                {[
                  ['Nama pengguna', profil.username],
                  ['Login terakhir', login === undefined ? '…' : formatTanggalJam(login)],
                ].map(([label, nilai]) => (
                  <div key={label} className="flex gap-2">
                    <dt className="flex-1 text-muted-foreground">{label}</dt>
                    <dd className="min-w-0 text-right font-medium wrap-break-word text-[#101828]">
                      {nilai}
                    </dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </section>

        <section className={`${kartu} flex flex-col gap-2.5`} aria-labelledby="judul-sandi">
          <h2 id="judul-sandi" className="font-heading font-bold text-[#101828]">
            Ubah kata sandi
          </h2>
          <FormKataSandi />
        </section>
      </div>

      <div className="flex flex-col gap-4">
        <section className={kartu} aria-labelledby="judul-panduan">
          <h2 id="judul-panduan" className="mb-4 font-heading font-bold text-[#101828]">
            Panduan penggunaan
          </h2>
          <ul className="space-y-2">
            {PANDUAN.map(([to, Ikon, judul, sub]) => (
              <li key={to}>
                <Link
                  to={to}
                  className="flex min-h-14 items-center gap-3 rounded-2xl bg-muted p-3 hover:bg-[#eceeed]"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-[#16a34a]">
                    <Ikon className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-[#101828]">{judul}</span>
                    <span className="block text-xs text-muted-foreground">{sub}</span>
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className={`${kartu} flex flex-wrap items-center gap-3`}>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#fdecec] text-[#dc2626]">
            <IkonKeluar className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#101828]">Keluar dari aplikasi</p>
            <p className="text-xs text-muted-foreground">Keluar dari akun di perangkat ini</p>
          </div>
          <button
            type="button"
            onClick={() => setKeluar(true)}
            className="inline-flex h-11 items-center rounded-full bg-[#dc2626] px-6 text-sm font-semibold text-white hover:brightness-95"
          >
            Keluar
          </button>
        </section>
      </div>
      <div className="lg:col-span-2">
        <JejakAudit />
      </div>
      {keluar && <ModalKeluar onTutup={() => setKeluar(false)} />}
    </div>
  );
}
