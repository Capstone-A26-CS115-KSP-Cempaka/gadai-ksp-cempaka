import { useEffect, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { ChevronRight, Lock, Search } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { Memuat, Tag } from '@/features/pengurus/anggota/bagian';
import {
  hariIniWib,
  inisial,
  sejak,
  statusGadai,
  useProfil,
} from '@/features/pengurus/anggota/util';
import { Lencana } from '@/features/pengurus/pemantauan/PemantauanPage';
import { kartu } from '@/features/pengurus/verifikasi/gaya';
import { formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';

// Penanda terburuk mewakili anggota (urutan keparahan sama dengan Pemantauan).
const BOBOT = { mendekati_jatuh_tempo: 1, menunggak: 2, mendekati_lelang: 3, siap_lelang: 4 };

const th = 'text-xs font-semibold tracking-[0.6px] text-muted-foreground uppercase';
const kolom =
  'grid grid-cols-[96px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 md:grid-cols-[96px_minmax(0,1fr)_64px_130px_130px]';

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

/** Panel kanan Figma P08: profil singkat + barang gadai, tanpa NIK & foto KTP. */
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
        <ul className="space-y-2.5">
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
 * Anggota untuk Pemilik, hanya baca (Figma P08 101:3959; FR-03): tabel + panel profil.
 * Tanpa NIK, foto KTP, alamat, dan nomor HP (back-end tidak mengirimnya ke pemilik).
 */
export function AnggotaPemilikPage() {
  useJudul('Anggota', 'Cari anggota dan transaksinya, tanpa data KTP');
  const [param, setParam] = useSearchParams();
  const [daftar, setDaftar] = useState(null);
  const [gadai, setGadai] = useState({});
  const [galat, setGalat] = useState('');
  const [cari, setCari] = useState('');

  useEffect(() => {
    api.get('/anggota', { params: { status_akun: 'aktif' } }).then(
      (r) => setDaftar(r.data.data),
      (e) => setGalat(e.message),
    );
    // Barang aktif, pokok, dan penanda per anggota; gagal = kolom itu kosong saja.
    api.get('/pemantauan').then(
      (r) => setGadai(ringkasPerAnggota(r.data.data)),
      () => {},
    );
  }, []);

  const kata = cari.trim().toLowerCase();
  const tampil = daftar?.filter(
    (a) =>
      !kata ||
      a.nama_sesuai_ktp.toLowerCase().includes(kata) ||
      a.kode_anggota?.toLowerCase().includes(kata),
  );
  const pilih = param.get('pilih') ?? (tampil?.[0] && String(tampil[0].id));
  const punyaGadai = daftar?.filter((a) => a.gadai_aktif > 0).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-[#101828]">
          {daftar ? `${daftar.length} anggota aktif, ${punyaGadai} punya gadai aktif` : ' '}
        </p>
        <label className="flex min-h-11 w-full items-center gap-2 rounded-full bg-white px-4 max-sm:order-first sm:w-64">
          <Search className="size-4 shrink-0 text-[#667085]" aria-hidden />
          <span className="sr-only">Cari anggota</span>
          <input
            type="search"
            value={cari}
            onChange={(e) => setCari(e.target.value)}
            placeholder="Cari kode / nama"
            className="w-full bg-transparent text-base outline-none sm:text-sm"
          />
        </label>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(280px,320px)] lg:items-stretch">
        <section className={kartu} aria-label="Daftar anggota">
          {galat && <Alert variant="error">{galat}</Alert>}
          {!daftar && !galat && <Memuat />}
          {tampil?.length === 0 && (
            <p className="text-sm text-muted-foreground">
              {kata ? 'Tidak ada anggota yang cocok.' : 'Belum ada anggota aktif.'}
            </p>
          )}
          {tampil?.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-border">
              <div
                className={cn(
                  kolom,
                  'hidden h-10 border-b border-border bg-muted px-4 md:grid',
                  th,
                )}
              >
                <span>Kode</span>
                <span>Nama</span>
                <span>Barang</span>
                <span>Pokok aktif</span>
                <span>Penanda</span>
              </div>
              <ul>
                {tampil.map((a) => {
                  const g = gadai[a.kode_anggota];
                  const dipilih = String(a.id) === pilih;
                  return (
                    <li key={a.id} className="border-b border-border last:border-0">
                      <button
                        type="button"
                        aria-pressed={dipilih}
                        onClick={() => setParam({ pilih: a.id }, { replace: true })}
                        className={cn(
                          kolom,
                          'min-h-12 w-full px-4 py-2.5 text-left text-sm max-sm:grid-cols-[minmax(0,1fr)] max-sm:py-3',
                          dipilih ? 'bg-[#e7f6ec]' : 'hover:bg-muted/60',
                        )}
                      >
                        <span className="min-w-0 space-y-0.5 sm:hidden">
                          <span className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#0b5d2a]">{a.kode_anggota}</span>
                            {g && <Lencana penanda={g.penanda} />}
                          </span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {a.nama_sesuai_ktp}, {a.gadai_aktif} barang
                          </span>
                          {g && (
                            <span className="block font-heading font-bold text-[#101828]">
                              {formatRupiah(g.pokok)}
                            </span>
                          )}
                        </span>
                        <span className="font-semibold text-[#0b5d2a] max-sm:hidden">
                          {a.kode_anggota}
                        </span>
                        <span className="min-w-0 truncate font-medium text-[#101828] max-sm:hidden">
                          {a.nama_sesuai_ktp}
                        </span>
                        <span className="text-[#101828] max-md:hidden">{a.gadai_aktif}</span>
                        <span className="text-[#101828] max-md:hidden">
                          {g ? formatRupiah(g.pokok) : '—'}
                        </span>
                        <span className="flex items-center justify-end gap-2 max-sm:hidden md:justify-start">
                          {g ? (
                            <Lencana penanda={g.penanda} />
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                          <ChevronRight
                            className="size-4 text-muted-foreground lg:hidden"
                            aria-hidden
                          />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </section>

        <aside className={kartu} aria-label="Profil anggota terpilih">
          {pilih ? (
            <PanelProfil id={pilih} />
          ) : (
            <p className="text-sm text-muted-foreground">Pilih anggota untuk melihat profilnya.</p>
          )}
        </aside>
      </div>
    </div>
  );
}

/** Tautan lama /pemilik/anggota/:id → panel profil di halaman Anggota. */
export function KeAnggotaPemilik() {
  const { id } = useParams();
  return <Navigate to={`/pemilik/anggota?pilih=${id}`} replace />;
}
