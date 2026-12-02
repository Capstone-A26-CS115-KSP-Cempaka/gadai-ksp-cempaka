import { useEffect, useState } from 'react';
import { ambilProfil } from '@/api/auth';
import { Alert } from '@/components/ui/alert';
import { FormKataSandi } from '@/features/anggota/ProfilPage';
import { useJudul } from '@/features/anggota/useJudul';
import { kartu } from '../verifikasi/gaya';

/** Akun pengurus: data login (GET /auth/saya) + ubah kata sandi (PATCH /auth/kata-sandi). */
export function AkunPage() {
  useJudul('Akun', 'Data login dan keamanan');
  const [profil, setProfil] = useState(null);
  const [galat, setGalat] = useState(null);

  useEffect(() => {
    ambilProfil().then(setProfil, (err) => setGalat(err.message));
  }, []);

  return (
    <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
      <section className={kartu} aria-labelledby="judul-akun">
        <h2 id="judul-akun" className="mb-3 font-heading font-bold text-[#101828]">
          Data akun
        </h2>
        {galat && <Alert variant="error">{galat}</Alert>}
        {!profil && !galat && <p className="text-sm text-muted-foreground">Memuat akun…</p>}
        {profil && (
          <dl className="text-sm">
            {[
              ['Nama pengguna', profil.username],
              ['Peran', 'Pengurus'],
            ].map(([label, nilai]) => (
              <div key={label} className="flex justify-between gap-4 py-1.5">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="min-w-0 font-semibold break-words">{nilai}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      <section className={`${kartu} flex flex-col`} aria-labelledby="judul-sandi">
        <h2 id="judul-sandi" className="mb-4 font-heading font-bold text-[#101828]">
          Ubah kata sandi
        </h2>
        <FormKataSandi />
      </section>
    </div>
  );
}
