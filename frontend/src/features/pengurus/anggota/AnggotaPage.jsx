import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Search, Wallet } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { formatRupiah, formatTanggal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { getPendaftaran } from '../verifikasi/api';
import { kartu, pill, ukuranAngka, warna } from '../verifikasi/gaya';
import { Baris, Tag, Memuat } from './bagian';
import { AKUN, hariIniWib, inisial, sejak, useProfil } from './util';

const layarLebar = () => window.matchMedia('(min-width: 1280px)').matches;

/** Panel kanan Figma 11 "Profil Anggota": ringkasan anggota yang dipilih. */
function PanelRingkas({ id }) {
  const { p, galat } = useProfil(id);
  const [hariIni] = useState(hariIniWib);

  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!p) return <Memuat />;
  const [labelAkun, warnaAkun] = AKUN[p.status_akun] ?? [p.status_akun, 'abu'];
  const aktif = p.gadai.filter((g) => g.status === 'gadai_aktif');
  return (
    <div className="flex h-full w-full min-w-0 flex-col gap-3">
      <div className="flex items-center gap-3">
        <span className="flex size-13 shrink-0 items-center justify-center rounded-full bg-[#e7f6ec] font-heading text-base font-bold text-[#0b5d2a]">
          {inisial(p.nama_sesuai_ktp)}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-heading text-base font-bold text-[#101828]">
            {p.nama_sesuai_ktp}
          </span>
          <span className="block truncate text-xs font-medium text-[#667085]">
            {p.kode_anggota} · anggota sejak {sejak(p)}
          </span>
        </span>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl bg-[#f5f7f6] px-3 py-2.5">
          <p className="text-xs font-medium text-[#667085]">Gadai aktif</p>
          <p className="font-heading text-base font-bold text-[#101828]">
            {p.statistik.gadai_aktif}
          </p>
        </div>
        <div className="min-w-0 rounded-2xl bg-[#f5f7f6] px-3 py-2.5">
          <p className="text-xs font-medium text-[#667085]">Pokok aktif</p>
          <p
            className={cn(
              'font-heading font-bold wrap-break-word text-[#101828]',
              ukuranAngka(formatRupiah(p.statistik.pokok_aktif), 'sedang'),
            )}
          >
            {formatRupiah(p.statistik.pokok_aktif)}
          </p>
        </div>
      </div>

      <p className="text-sm font-semibold text-[#101828]">Barang gadai aktif</p>
      {aktif.length === 0 && <p className="text-sm text-[#667085]">Tidak ada gadai aktif.</p>}
      {aktif.map((g) => (
        <Link
          key={g.kode}
          to={`/pengurus/pembayaran/${g.kode}`}
          className="flex min-h-11 items-center gap-2.5 rounded-2xl border border-[#e4e7ec] p-3 hover:bg-[#f9faf9]"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#e7f6ec]">
            <Wallet className="size-4 text-[#0b5d2a]" aria-hidden />
          </span>
          <span className="min-w-0 flex-1 text-xs">
            <span className="block truncate font-semibold text-[#101828]">
              {g.kode} · {g.nama_barang}
            </span>
            <span
              className={cn(
                'block font-medium',
                g.jatuh_tempo < hariIni ? 'text-[#dc2626]' : 'text-[#667085]',
              )}
            >
              JT {formatTanggal(g.jatuh_tempo)}
              {g.jatuh_tempo < hariIni && ' · lewat jatuh tempo'}
            </span>
          </span>
          <ChevronRight className="size-3.5 shrink-0 text-[#667085]" aria-hidden />
        </Link>
      ))}

      <hr className="border-[#e4e7ec]" />
      <p className="text-sm font-semibold text-[#101828]">Akun login</p>
      <dl className="space-y-2">
        <Baris label="Nama pengguna">{p.username ?? '-'}</Baris>
        <Baris label="Status akun">
          <Tag warna={warnaAkun}>{labelAkun}</Tag>
        </Baris>
        <Baris label="NIK">{p.nik_tersamar ?? '–'}</Baris>
      </dl>
      <div className="flex-1" />
      <Link to={`/pengurus/anggota/${p.id}`} className={cn(pill, warna.gelap)}>
        Buka profil lengkap
      </Link>
    </div>
  );
}

/**
 * Figma "11 Anggota": daftar anggota aktif + ringkasan profil di panel kanan (layar lebar).
 * Di ponsel baris langsung membuka Profil Anggota (Figma 23).
 * Tab Aktif / Nonaktif (BR-14). Belum ada (fiturnya belum dibuat): tombol Daftarkan di kantor.
 */
export function AnggotaPage() {
  useJudul('Anggota', 'Cari anggota dan seluruh transaksinya');
  const [daftar, setDaftar] = useState(null);
  const [galat, setGalat] = useState('');
  const [cari, setCari] = useState('');
  const [pilih, setPilih] = useState(null);
  const [status, setStatus] = useState('aktif');
  // Panel ringkas hanya di layar lebar; di ponsel tidak dirender agar profilnya tidak ikut dimuat.
  const [lebar] = useState(layarLebar);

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
  const terpilih = tersaring?.some((a) => a.id === pilih) ? pilih : tersaring?.[0]?.id;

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
                'inline-flex min-h-11 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold',
                status === k ? 'bg-[#0e2a1a] text-white' : 'text-[#667085]',
              )}
            >
              {label}
              {status === k && daftar && (
                <span className="rounded-full bg-[#99ff00] px-1.5 text-[#0e2a1a]">
                  {daftar.length}
                </span>
              )}
            </button>
          ))}
        </div>
        <label className="flex min-h-11 flex-1 items-center gap-2 rounded-full bg-white px-3.5 sm:ml-auto sm:max-w-60">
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

      <div className="flex flex-col gap-4 xl:flex-row xl:items-start">
        <section className={cn(kartu, 'min-w-0 flex-1 space-y-3')} aria-label="Daftar anggota">
          {galat && <Alert variant="error">{galat}</Alert>}
          {!daftar && !galat && <Memuat />}
          {tersaring?.length === 0 && (
            <p className="rounded-2xl bg-[#f5f7f6] p-4 text-sm text-[#667085]">
              {kata
                ? 'Tidak ada anggota yang cocok.'
                : status === 'aktif'
                  ? 'Belum ada anggota aktif.'
                  : 'Tidak ada anggota nonaktif.'}
            </p>
          )}
          {tersaring?.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-[#e4e7ec]">
              <div className="hidden h-10 items-center gap-3 border-b border-[#e4e7ec] bg-[#f5f7f6] px-4 text-xs font-semibold tracking-[0.6px] text-[#667085] md:flex">
                <span className="w-20 shrink-0">KODE</span>
                <span className="min-w-0 flex-1">NAMA SESUAI KTP</span>
                <span className="w-32 shrink-0">NIK</span>
                <span className="w-12 shrink-0">AKTIF</span>
                <span className="w-20 shrink-0">AKUN</span>
              </div>
              <ul className="divide-y divide-[#e4e7ec]">
                {tersaring.map((a) => {
                  const dipilih = a.id === terpilih;
                  const [labelAkun, warnaAkun] = AKUN[a.status_akun] ?? [a.status_akun, 'abu'];
                  return (
                    <li key={a.id}>
                      <Link
                        to={`/pengurus/anggota/${a.id}`}
                        onClick={(e) => {
                          if (!layarLebar()) return; // ponsel: langsung ke halaman profil
                          e.preventDefault();
                          setPilih(a.id);
                        }}
                        aria-current={dipilih ? 'true' : undefined}
                        className={cn(
                          'flex min-h-12.5 items-center gap-3 px-4 py-2.5 text-sm hover:bg-[#f5f7f6]',
                          dipilih && 'xl:bg-[#e7f6ec] xl:hover:bg-[#e7f6ec]',
                        )}
                      >
                        <span className="hidden w-20 shrink-0 font-semibold text-[#0b5d2a] md:block">
                          {a.kode_anggota}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium text-[#101828]">
                            {a.nama_sesuai_ktp}
                          </span>
                          <span className="block text-xs text-[#667085] md:hidden">
                            {a.kode_anggota} · {a.gadai_aktif} gadai aktif
                          </span>
                        </span>
                        <span className="hidden w-32 shrink-0 truncate font-medium text-[#101828] md:block">
                          {a.nik_tersamar ?? '–'}
                        </span>
                        <span className="hidden w-12 shrink-0 font-medium text-[#101828] md:block">
                          {a.gadai_aktif}
                        </span>
                        <span className="hidden w-20 shrink-0 md:block">
                          <Tag warna={warnaAkun}>{labelAkun}</Tag>
                        </span>
                        <ChevronRight
                          className="size-4 shrink-0 text-[#667085] md:hidden"
                          aria-hidden
                        />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>

        {lebar && (
          <aside
            className={cn(kartu, 'hidden xl:sticky xl:top-6 xl:flex xl:w-90 xl:shrink-0')}
            aria-label="Ringkasan anggota"
          >
            {terpilih ? (
              <PanelRingkas id={terpilih} />
            ) : (
              <p className="text-sm text-[#667085]">Pilih anggota untuk melihat ringkasannya.</p>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
