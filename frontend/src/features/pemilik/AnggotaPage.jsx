import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { ChevronRight, Lock, Search, Users } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { KepalaAlur } from '@/features/pengurus/alur';
import { Memuat, Tag } from '@/features/pengurus/anggota/bagian';
import {
  hariIniWib,
  inisial,
  sejak,
  statusGadai,
  useProfil,
} from '@/features/pengurus/anggota/util';
import { halamanDariUrl, PER_HALAMAN } from '@/features/pengurus/pemantauan/halaman';
import { Lencana } from '@/features/pengurus/pemantauan/Lencana';
import { Paginasi } from '@/features/pengurus/pemantauan/Paginasi';
import { getDaftarAnggota } from '@/features/pengurus/verifikasi/api';
import { kartu, pill, warna } from '@/features/pengurus/verifikasi/gaya';
import { formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';

// Penanda terburuk mewakili anggota (urutan keparahan sama dengan Pemantauan).
const BOBOT = { mendekati_jatuh_tempo: 1, menunggak: 2, mendekati_lelang: 3, siap_lelang: 4 };

/** Gadai aktif per kode anggota dari /pemantauan → { jumlah, pokok, penanda }. */
function ringkasPerAnggota(data) {
  const hasil = {};
  for (const t of data ?? []) {
    const k = t.anggota.kode_anggota;
    const r = (hasil[k] ??= { jumlah: 0, pokok: 0, penanda: 'lancar' });
    r.jumlah += 1;
    r.pokok += t.pinjaman;
    if ((BOBOT[t.penanda] ?? 0) > (BOBOT[r.penanda] ?? 0)) r.penanda = t.penanda;
  }
  return hasil;
}

/** Profil singkat + barang gadai, tanpa NIK & foto KTP. */
function PanelProfil({ id }) {
  const { p, galat } = useProfil(id);
  const [hariIni] = useState(hariIniWib);
  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!p) return <Memuat />;
  return (
    <div className="flex h-full flex-col gap-4">
      <div className="flex items-center gap-3">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-[#e7f6ec] font-heading font-bold text-[#0b5d2a]">
          {inisial(p.nama_sesuai_ktp)}
        </span>
        <div className="min-w-0">
          <p className="font-heading font-bold wrap-break-word text-[#101828]">
            {p.nama_sesuai_ktp}
          </p>
          <p className="text-xs text-muted-foreground">
            {p.kode_anggota}, anggota sejak {sejak(p)}
          </p>
        </div>
      </div>
      <div className="rounded-2xl bg-secondary px-4 py-3.5 text-white">
        <p className="text-xs text-white/75">Total pokok gadai aktif</p>
        <p className="font-heading text-2xl font-bold text-[#99ff00]">
          {formatRupiah(p.statistik.pokok_aktif)}
        </p>
      </div>
      <div>
        <h3 className="mb-2.5 text-sm font-semibold text-[#101828]">Barang gadai & status</h3>
        {p.gadai.length === 0 && (
          <p className="text-sm text-muted-foreground">Belum pernah menggadai.</p>
        )}
        <ul className="space-y-2.5 sm:grid sm:grid-cols-2 sm:gap-2.5 sm:space-y-0">
          {p.gadai.map((g) => {
            const [label, warna] = statusGadai(g, hariIni);
            return (
              <li key={g.kode}>
                <Link
                  to={`/pemilik/transaksi/${g.kode}`}
                  className="flex items-center gap-3 rounded-2xl border border-border px-3.5 py-2.5 hover:bg-muted"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block text-xs font-semibold text-[#0b5d2a]">{g.kode}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {g.nama_barang}
                    </span>
                  </span>
                  <Tag warna={warna}>{label}</Tag>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
      <p className="mt-auto flex items-center gap-2 rounded-xl bg-muted px-3.5 py-3 text-xs text-muted-foreground">
        <Lock className="size-3.5 shrink-0" aria-hidden /> NIK dan foto KTP tidak ditampilkan untuk
        Pemilik.
      </p>
    </div>
  );
}

/**
 * Anggota untuk Pemilik, hanya baca (FR-03). Tampilan daftar sama dengan Anggota pengurus
 * (Figma S-33/MS-33); baris membuka profil singkat. Tanpa NIK, foto KTP, alamat, dan nomor HP
 * (back-end tidak mengirimnya ke pemilik). Per halaman dari server seperti Anggota pengurus:
 * 20 per halaman, cari & halaman di URL (?cari=, ?hal=), mengubah cari kembali ke halaman 1.
 */
export function AnggotaPemilikPage() {
  useJudul('Anggota', 'Cari anggota dan transaksinya, tanpa data KTP');
  const [param, setParam] = useSearchParams();
  const cari = param.get('cari') ?? '';
  const halaman = halamanDariUrl(param.get('hal'), Number.MAX_SAFE_INTEGER);
  const [kata, setKata] = useState(cari);
  const [hasil, setHasil] = useState(null); // { kunci, d } | { kunci, galat }
  const [gadai, setGadai] = useState(null);
  const refDaftar = useRef(null);

  const kunci = `${cari}|${halaman}`;
  useEffect(() => {
    let usang = false;
    const k = `${cari}|${halaman}`;
    getDaftarAnggota({ status_akun: 'aktif', cari, page: halaman, limit: PER_HALAMAN }).then(
      (d) => !usang && setHasil({ kunci: k, d }),
      (e) => !usang && setHasil({ kunci: k, galat: e.message }),
    );
    return () => {
      usang = true;
    };
  }, [cari, halaman]);

  useEffect(() => {
    // Barang aktif, pokok, dan penanda per anggota; gagal = kolom itu kosong saja.
    api.get('/pemantauan').then(
      (r) => setGadai(ringkasPerAnggota(r.data.data)),
      () => setGadai({}),
    );
  }, []);

  // Hasil cari/halaman lama tidak ditampilkan saat yang baru dimuat.
  const kini = hasil?.kunci === kunci ? hasil : null;
  const halamanTerakhir = kini?.d?.meta.total_halaman;

  const ubah = (k, v) => {
    const p = new URLSearchParams(param);
    if (v) p.set(k, v);
    else p.delete(k);
    if (k !== 'hal') p.delete('hal');
    setParam(p, { replace: true });
  };
  const gantiHalaman = (n) => {
    ubah('hal', n > 1 ? String(n) : '');
    refDaftar.current?.scrollIntoView({ block: 'start' });
  };
  // ?hal= melewati halaman terakhir (mis. daftar menyusut) → pindah ke halaman terakhir.
  useEffect(() => {
    if (halamanTerakhir && halaman > halamanTerakhir) {
      const p = new URLSearchParams(param);
      if (halamanTerakhir > 1) p.set('hal', String(halamanTerakhir));
      else p.delete('hal');
      setParam(p, { replace: true });
    }
  }, [halaman, halamanTerakhir, param, setParam]);

  // Tautan lama ?pilih=id → halaman profil.
  const pilih = param.get('pilih');
  if (pilih) return <Navigate to={`/pemilik/anggota/${pilih}`} replace />;

  const tampil = kini?.d?.data;
  const total = kini?.d?.meta.total;
  // Anggota yang punya gadai aktif = anggota yang muncul di Pemantauan (semua gadai aktif).
  const punyaGadai = gadai && Object.keys(gadai).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="inline-flex min-h-10 w-fit items-center gap-1.5 rounded-full bg-[#0e2a1a] px-4 text-sm font-semibold text-white ring-4 ring-white">
            Anggota aktif
            {total != null && !cari && (
              <span className="rounded-full bg-[#b6f24a] px-1.5 text-xs text-[#0e2a1a]">
                {total}
              </span>
            )}
          </span>
          {punyaGadai != null && (
            <span className="text-sm text-[#667085]">{punyaGadai} punya gadai aktif</span>
          )}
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
        className={cn(kartu, 'scroll-mt-20 space-y-2 p-4 sm:p-5 lg:scroll-mt-4')}
        aria-label="Daftar anggota"
      >
        {kini?.galat && <Alert variant="error">{kini.galat}</Alert>}
        {!kini && <Memuat />}
        {tampil?.length === 0 && (
          <div className="flex flex-col items-center px-4 py-14 text-center">
            <span className="flex size-14 items-center justify-center rounded-full border border-[#e4e7ec] text-[#0b5d2a]">
              <Users className="size-6" aria-hidden />
            </span>
            <p className="mt-4 font-heading font-bold text-[#101828]">
              {cari ? 'Tidak ada anggota yang cocok' : 'Belum ada anggota aktif'}
            </p>
            <p className="mt-1 max-w-sm text-sm text-[#667085]">
              {cari
                ? 'Coba kode atau nama lain.'
                : 'Anggota yang pendaftarannya diterima akan muncul di sini.'}
            </p>
          </div>
        )}
        {tampil?.length > 0 && (
          <ul className="space-y-2">
            {tampil.map((a) => {
              const g = gadai?.[a.kode_anggota];
              const penanda = g && <Lencana penanda={g.penanda} />;
              return (
                <li key={a.id}>
                  <Link
                    to={`/pemilik/anggota/${a.id}`}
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
                        {a.kode_anggota}
                        {g && `, pokok ${formatRupiah(g.pokok)}`}
                      </span>
                      {/* HP (Figma MS-33): penanda di bawah nama, jumlah gadai di kanan bawah. */}
                      {penanda && <span className="mt-1 block sm:hidden">{penanda}</span>}
                      <span className="block text-right text-sm font-medium text-[#101828] sm:hidden">
                        {a.gadai_aktif} gadai aktif
                      </span>
                    </span>
                    <span className="hidden shrink-0 text-sm text-[#101828] sm:block">
                      {a.gadai_aktif} gadai aktif
                    </span>
                    {/* Selebar lencana terpanjang ("Mendekati batas lelang"), rata kanan: tidak menutupi panah. */}
                    <span className="hidden w-48 shrink-0 justify-end sm:flex">{penanda}</span>
                    <ChevronRight className="size-4 shrink-0 text-[#667085]" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {tampil?.length > 0 && (
          <Paginasi
            halaman={Math.min(halaman, halamanTerakhir)}
            jumlah={total}
            onGanti={gantiHalaman}
            satuan="anggota"
            label="Halaman daftar anggota"
          />
        )}
      </section>
    </div>
  );
}

/** Profil anggota untuk pemilik: panel singkat, tanpa NIK & foto KTP. */
export function ProfilAnggotaPemilikPage() {
  const { id } = useParams();
  useJudul('Profil Anggota', 'Ringkasan anggota dan barang gadainya');
  return (
    <div className="space-y-4">
      <KepalaAlur label="Anggota" ke="/pemilik/anggota" />
      <section className={cn(kartu, 'p-4 sm:p-5')} aria-label="Profil anggota">
        <PanelProfil id={id} />
      </section>
    </div>
  );
}
