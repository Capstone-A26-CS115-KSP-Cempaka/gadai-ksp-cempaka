import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Search, Users } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { cn } from '@/lib/utils';
import { getPendaftaran } from '../verifikasi/api';
import { kartu } from '../verifikasi/gaya';
import { Memuat, Tag } from './bagian';
import { AKUN, inisial } from './util';

/**
 * Figma S-33: daftar anggota; baris membuka Profil Anggota (S-34..S-35b).
 * Tab Aktif / Nonaktif (BR-14).
 */
export function AnggotaPage() {
  useJudul('Anggota', 'Cari anggota dan seluruh transaksinya');
  const [daftar, setDaftar] = useState(null);
  const [galat, setGalat] = useState('');
  const [cari, setCari] = useState('');
  const [status, setStatus] = useState('aktif');

  useEffect(() => {
    let usang = false;
    getPendaftaran(status).then(
      (d) => !usang && setDaftar(d),
      (e) => !usang && setGalat(e.message),
    );
    return () => {
      usang = true;
    };
  }, [status]);

  const kata = cari.trim().toLowerCase();
  const tersaring = daftar?.filter(
    (a) =>
      !kata ||
      a.nama_sesuai_ktp.toLowerCase().includes(kata) ||
      a.kode_anggota?.toLowerCase().includes(kata),
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="flex w-fit gap-1 rounded-full bg-white p-1">
          {[
            ['aktif', 'Anggota aktif'],
            ['nonaktif', 'Nonaktif'],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={status === k}
              onClick={() => {
                if (status === k) return;
                setDaftar(null);
                setGalat('');
                setStatus(k);
              }}
              className={cn(
                'inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold',
                status === k ? 'bg-[#0e2a1a] text-white' : 'text-[#667085]',
              )}
            >
              {label}
              {status === k && daftar && (
                <span className="rounded-full bg-[#b6f24a] px-1.5 text-xs text-[#0e2a1a]">
                  {daftar.length}
                </span>
              )}
            </button>
          ))}
        </div>
        <label className="flex min-h-11 flex-1 items-center gap-2 rounded-full bg-white px-4 sm:ml-auto sm:max-w-64">
          <Search className="size-4 shrink-0 text-[#667085]" aria-hidden />
          <span className="sr-only">Cari anggota</span>
          <input
            type="search"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Cari kode / nama"
            className="w-full bg-transparent text-base outline-none placeholder:text-[#667085] sm:text-sm"
          />
        </label>
      </div>

      <section className={cn(kartu, 'space-y-2 p-4 sm:p-5')} aria-label="Daftar anggota">
        {galat && <Alert variant="error">{galat}</Alert>}
        {!daftar && !galat && <Memuat />}
        {tersaring?.length === 0 && (
          <div className="flex flex-col items-center px-4 py-14 text-center">
            <span className="flex size-14 items-center justify-center rounded-full border border-[#e4e7ec] text-[#0b5d2a]">
              <Users className="size-6" aria-hidden />
            </span>
            <p className="mt-4 font-heading font-bold text-[#101828]">
              {kata
                ? 'Tidak ada anggota yang cocok'
                : status === 'aktif'
                  ? 'Belum ada anggota aktif'
                  : 'Tidak ada anggota nonaktif'}
            </p>
            <p className="mt-1 max-w-sm text-sm text-[#667085]">
              {kata
                ? 'Coba kode atau nama lain.'
                : 'Anggota yang pendaftarannya diterima akan muncul di sini.'}
            </p>
          </div>
        )}
        {tersaring?.length > 0 && (
          <ul className="space-y-2">
            {tersaring.map((a) => {
              const [labelAkun, warnaAkun] = AKUN[a.status_akun] ?? [a.status_akun, 'abu'];
              return (
                <li key={a.id}>
                  <Link
                    to={`/pengurus/anggota/${a.id}`}
                    className="flex min-h-16 items-center gap-3 rounded-2xl bg-[#f5f7f6] px-3.5 py-2.5 hover:bg-[#eef1ef]"
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#e7f6ec] text-sm font-semibold text-[#0b5d2a]">
                      {inisial(a.nama_sesuai_ktp)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-[#101828]">
                        {a.nama_sesuai_ktp}
                      </span>
                      <span className="block truncate text-xs text-[#667085]">
                        {a.kode_anggota}, NIK {a.nik_tersamar ?? '–'}
                      </span>
                      {/* HP (Figma MS-33): status di bawah nama, jumlah gadai di kanan bawah. */}
                      <span className="mt-1 block sm:hidden">
                        <Tag warna={warnaAkun}>{labelAkun}</Tag>
                      </span>
                      <span className="block text-right text-sm font-medium text-[#101828] sm:hidden">
                        {a.gadai_aktif} gadai aktif
                      </span>
                    </span>
                    <span className="hidden text-sm text-[#101828] sm:block">
                      {a.gadai_aktif} gadai aktif
                    </span>
                    <span className="hidden w-24 sm:block">
                      <Tag warna={warnaAkun}>{labelAkun}</Tag>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-[#667085]" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
