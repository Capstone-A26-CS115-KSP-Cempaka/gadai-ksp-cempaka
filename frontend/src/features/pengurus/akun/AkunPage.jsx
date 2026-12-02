import { useEffect, useState } from 'react';
import { api } from '@/api/axios';
import { ambilProfil } from '@/api/auth';
import { Alert } from '@/components/ui/alert';
import { FormKataSandi } from '@/features/anggota/ProfilPage';
import { useJudul } from '@/features/anggota/useJudul';
import { formatTanggalJam } from '@/lib/format';
import { kartu } from '../verifikasi/gaya';

const kolomAudit = 'grid gap-x-3 gap-y-0.5 px-4 sm:grid-cols-[170px_1fr_130px] sm:items-center';

/**
 * Akun pengurus (Figma "15 Akun" 67:1836): profil + login terakhir, ubah kata sandi, jejak audit
 * (GET /auth/saya, PATCH /auth/kata-sandi, GET /jejak-audit).
 * Belum dipasang: nama lengkap (tidak ada kolomnya di Pengguna) dan reset data demo.
 */
export function AkunPage() {
  useJudul('Akun', 'Profil, keamanan, dan jejak aktivitas');
  const [profil, setProfil] = useState(null);
  const [galat, setGalat] = useState(null);
  const [aktivitas, setAktivitas] = useState(null);
  const [galatAktivitas, setGalatAktivitas] = useState(null);

  useEffect(() => {
    ambilProfil().then(setProfil, (err) => setGalat(err.message));
    api.get('/jejak-audit').then(
      (r) => setAktivitas(r.data.data),
      (err) => setGalatAktivitas(err.message),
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
    <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start">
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
                  [
                    'Login terakhir',
                    aktivitas || galatAktivitas ? formatTanggalJam(aktivitas?.login_terakhir) : '…',
                  ],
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

      <section className={`${kartu} space-y-3`} aria-labelledby="judul-audit">
        <div>
          <h2 id="judul-audit" className="font-heading font-bold text-[#101828]">
            Jejak audit
          </h2>
          <p className="text-xs font-medium text-muted-foreground">
            20 aktivitas terakhir akun ini, termasuk login
          </p>
        </div>
        {galatAktivitas && <Alert variant="error">{galatAktivitas}</Alert>}
        {!aktivitas && !galatAktivitas && (
          <p className="text-sm text-muted-foreground">Memuat aktivitas…</p>
        )}
        {aktivitas?.aktivitas.length === 0 && (
          <p className="text-sm text-muted-foreground">Belum ada aktivitas tercatat.</p>
        )}
        {aktivitas?.aktivitas.length > 0 && (
          <div className="overflow-hidden rounded-2xl border border-border">
            <div
              className={`${kolomAudit} hidden h-10 border-b border-border bg-muted text-xs font-semibold tracking-[0.6px] text-muted-foreground sm:grid`}
              aria-hidden
            >
              <span>WAKTU</span>
              <span>AKSI</span>
              <span>OBJEK</span>
            </div>
            <ul>
              {aktivitas.aktivitas.map((a) => (
                <li
                  key={a.id}
                  className={`${kolomAudit} border-b border-border py-3 text-sm last:border-0`}
                >
                  <span className="text-muted-foreground">{formatTanggalJam(a.waktu)}</span>
                  <span className="font-medium text-[#101828]">{a.aksi}</span>
                  <span className="font-semibold wrap-break-word text-[#0b5d2a]">
                    {a.objek ?? '-'}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
