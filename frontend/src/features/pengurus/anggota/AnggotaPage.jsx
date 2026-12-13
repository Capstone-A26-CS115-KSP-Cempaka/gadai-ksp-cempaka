import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, Search, Users } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { cn } from '@/lib/utils';
import { halamanDariUrl, PER_HALAMAN } from '../pemantauan/halaman';
import { Paginasi } from '../pemantauan/Paginasi';
import { getDaftarAnggota } from '../verifikasi/api';
import { kartu, pill, warna } from '../verifikasi/gaya';
import { Memuat, Tag } from './bagian';
import { AKUN, inisial } from './util';

const STATUS = [
  ['aktif', 'Anggota aktif'],
  ['nonaktif', 'Nonaktif'],
];

/**
 * Figma S-33: daftar anggota; baris membuka Profil Anggota (S-34..S-35b).
 * Tab Aktif / Nonaktif (BR-14). Per halaman dari server, aturannya sama dengan Pemantauan:
 * 20 per halaman, tab/cari/halaman di URL (?status=, ?cari=, ?hal=) supaya tombol kembali dari
 * profil tetap di halaman yang sama, dan mengubah saringan kembali ke halaman 1.
 */
export function AnggotaPage() {
  useJudul('Anggota', 'Cari anggota dan seluruh transaksinya');
  const [params, setParams] = useSearchParams();
  const status = params.get('status') === 'nonaktif' ? 'nonaktif' : 'aktif';
  const cari = params.get('cari') ?? '';
  // Batas atas dari server (meta.total_halaman) baru diketahui setelah dimuat.
  const halaman = halamanDariUrl(params.get('hal'), Number.MAX_SAFE_INTEGER);
  const [kata, setKata] = useState(cari);
  const [hasil, setHasil] = useState(null); // { kunci, d } | { kunci, galat }
  const refDaftar = useRef(null);

  const kunci = `${status}|${cari}|${halaman}`;
  useEffect(() => {
    let usang = false;
    const k = `${status}|${cari}|${halaman}`;
    getDaftarAnggota({ status_akun: status, cari, page: halaman, limit: PER_HALAMAN }).then(
      (d) => !usang && setHasil({ kunci: k, d }),
      (e) => !usang && setHasil({ kunci: k, galat: e.message }),
    );
    return () => {
      usang = true;
    };
  }, [status, cari, halaman]);
  // Hasil saringan lama tidak ditampilkan saat saringan baru dimuat.
  const kini = hasil?.kunci === kunci ? hasil : null;
  const total = kini?.d?.meta.total;
  const halamanTerakhir = kini?.d?.meta.total_halaman;

  // Mengubah saringan selalu kembali ke halaman 1 (?hal= dihapus).
  const ubah = (k, v) => {
    const p = new URLSearchParams(params);
    if (v) p.set(k, v);
    else p.delete(k);
    if (k !== 'hal') p.delete('hal');
    setParams(p, { replace: true });
  };
  const gantiHalaman = (n) => {
    ubah('hal', n > 1 ? String(n) : '');
    refDaftar.current?.scrollIntoView({ block: 'start' });
  };
  // ?hal= melewati halaman terakhir (mis. daftar menyusut) → pindah ke halaman terakhir.
  useEffect(() => {
    if (halamanTerakhir && halaman > halamanTerakhir) {
      const p = new URLSearchParams(params);
      if (halamanTerakhir > 1) p.set('hal', String(halamanTerakhir));
      else p.delete('hal');
      setParams(p, { replace: true });
    }
  }, [halaman, halamanTerakhir, params, setParams]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="flex w-fit gap-1 rounded-full bg-white p-1">
          {STATUS.map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={status === k}
              onClick={() => status !== k && ubah('status', k === 'aktif' ? '' : k)}
              className={cn(
                'inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold',
                status === k ? 'bg-[#0e2a1a] text-white' : 'text-[#667085]',
              )}
            >
              {label}
              {status === k && total != null && (
                <span className="rounded-full bg-[#b6f24a] px-1.5 text-xs text-[#0e2a1a]">
                  {total}
                </span>
              )}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ubah('cari', kata.trim());
          }}
          className="flex gap-2 sm:ml-auto sm:w-80"
        >
          <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-white px-4">
            <Search className="size-4 shrink-0 text-[#667085]" aria-hidden />
            <span className="sr-only">Cari anggota</span>
            <input
              type="search"
              value={kata}
              onChange={(e) => setKata(e.target.value)}
              maxLength={100}
              placeholder="Cari kode / nama"
              className="w-full min-w-0 bg-transparent text-base outline-none placeholder:text-[#667085] sm:text-sm"
            />
          </label>
          <button type="submit" className={cn(pill, warna.gelap, 'h-11 px-5')}>
            Cari
          </button>
        </form>
      </div>

      <section
        ref={refDaftar}
        className={cn(kartu, 'scroll-mt-4 space-y-3 p-4 sm:p-5')}
        aria-label="Daftar anggota"
      >
        {kini?.galat && <Alert variant="error">{kini.galat}</Alert>}
        {!kini && <Memuat />}
        {kini?.d && kini.d.data.length === 0 && halaman <= halamanTerakhir && (
          <div className="flex flex-col items-center px-4 py-14 text-center">
            <span className="flex size-14 items-center justify-center rounded-full border border-[#e4e7ec] text-[#0b5d2a]">
              <Users className="size-6" aria-hidden />
            </span>
            <p className="mt-4 font-heading font-bold text-[#101828]">
              {cari
                ? 'Tidak ada anggota yang cocok'
                : status === 'aktif'
                  ? 'Belum ada anggota aktif'
                  : 'Tidak ada anggota nonaktif'}
            </p>
            <p className="mt-1 max-w-sm text-sm text-[#667085]">
              {cari
                ? 'Coba kode atau nama lain.'
                : 'Anggota yang pendaftarannya diterima akan muncul di sini.'}
            </p>
          </div>
        )}
        {kini?.d?.data.length > 0 && (
          <>
            <ul className="space-y-2">
              {kini.d.data.map((a) => {
                const [labelAkun, warnaAkun] = AKUN[a.status_akun] ?? [a.status_akun, 'abu'];
                return (
                  <li key={a.id}>
                    <Link
                      to={`/pengurus/anggota/${a.id}`}
                      state={{
                        kembali: `/pengurus/anggota${params.toString() ? `?${params}` : ''}`,
                      }}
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
            <Paginasi
              halaman={Math.min(halaman, kini.d.meta.total_halaman)}
              jumlah={kini.d.meta.total}
              onGanti={gantiHalaman}
              satuan="anggota"
              label="Halaman daftar anggota"
            />
          </>
        )}
      </section>
    </div>
  );
}
