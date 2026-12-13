import { useEffect, useState } from 'react';
import { api } from '@/api/axios';
import { ambilProfil } from '@/api/auth';
import { Alert } from '@/components/ui/alert';
import { FormKataSandi } from '@/features/anggota/ProfilPage';
import { useJudul } from '@/features/anggota/useJudul';
import { formatTanggalJam } from '@/lib/format';
import { kartu } from '../verifikasi/gaya';
import { JejakAudit } from './JejakAudit';
import { PanduanPengurus } from './PanduanPengurus';

/**
 * Akun pengurus (Figma "15 Akun" 67:1836): profil + login terakhir, ubah kata sandi, panduan
 * penggunaan (dropdown, sama dengan Anggota & Pemilik), jejak audit
 * (GET /auth/saya, PATCH /auth/kata-sandi, GET /jejak-audit).
 * Belum dipasang: nama lengkap (tidak ada kolomnya di Pengguna) dan reset data demo.
 */
export function AkunPage() {
  useJudul('Akun', 'Profil, keamanan, dan jejak aktivitas');
  const [profil, setProfil] = useState(null);
  const [galat, setGalat] = useState(null);
  const [login, setLogin] = useState(undefined);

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
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)]">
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
                    <span className="size-1.5 rounded-full bg-[#99ff00]" aria-hidden /> Pengurus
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

        <section className={`${kartu} flex flex-1 flex-col gap-2.5`} aria-labelledby="judul-sandi">
          <h2 id="judul-sandi" className="font-heading font-bold text-[#101828]">
            Ubah kata sandi
          </h2>
          <FormKataSandi />
        </section>
      </div>

      <div className="flex flex-col gap-4">
        {/* Memanjang setinggi kolom kiri (flex-1), tanpa ruang kosong. */}
        <section className={`${kartu} flex-1`} aria-labelledby="judul-panduan">
          <h2 id="judul-panduan" className="mb-4 font-heading font-bold text-[#101828]">
            Panduan penggunaan
          </h2>
          <PanduanPengurus />
        </section>
      </div>
      <div className="lg:col-span-2">
        <JejakAudit />
      </div>
    </div>
  );
}
