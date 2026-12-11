import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Lock, Search } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { Memuat, Tag } from '@/features/pengurus/anggota/bagian';
import { AKUN, hariIniWib, statusGadai, useProfil } from '@/features/pengurus/anggota/util';
import { kartu } from '@/features/pengurus/verifikasi/gaya';
import { formatRupiah, formatTanggal } from '@/lib/format';

/**
 * Anggota untuk Pemilik, hanya baca (IA pemilik "Anggota", FR-03): daftar + profil.
 * Tanpa NIK, foto KTP, alamat, dan nomor HP (back-end tidak mengirimnya ke pemilik).
 */
export function AnggotaPemilikPage() {
  useJudul('Anggota', 'Daftar anggota aktif dan barang gadainya');
  const [daftar, setDaftar] = useState(null);
  const [galat, setGalat] = useState('');
  const [cari, setCari] = useState('');

  useEffect(() => {
    api.get('/anggota', { params: { status_akun: 'aktif' } }).then(
      (r) => setDaftar(r.data.data),
      (e) => setGalat(e.message),
    );
  }, []);

  const kata = cari.trim().toLowerCase();
  const tampil = daftar?.filter(
    (a) =>
      !kata ||
      a.nama_sesuai_ktp.toLowerCase().includes(kata) ||
      a.kode_anggota?.toLowerCase().includes(kata),
  );

  return (
    <section className={`${kartu} space-y-3`} aria-label="Daftar anggota">
      <label className="flex min-h-11 items-center gap-2 rounded-full bg-muted px-3.5 sm:max-w-72">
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
      {galat && <Alert variant="error">{galat}</Alert>}
      {!daftar && !galat && <Memuat />}
      {tampil?.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {kata ? 'Tidak ada anggota yang cocok.' : 'Belum ada anggota aktif.'}
        </p>
      )}
      {tampil?.length > 0 && (
        <ul className="overflow-hidden rounded-2xl border border-border">
          {tampil.map((a) => (
            <li key={a.id} className="border-b border-border last:border-0">
              <Link
                to={`/pemilik/anggota/${a.id}`}
                className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-muted"
              >
                <span className="w-24 shrink-0 text-sm font-semibold text-[#0b5d2a]">
                  {a.kode_anggota}
                </span>
                <span className="min-w-0 flex-1 text-sm font-medium wrap-break-word text-[#101828]">
                  {a.nama_sesuai_ktp}
                </span>
                <span className="text-xs text-muted-foreground">{a.gadai_aktif} barang aktif</span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ProfilAnggotaPemilikPage() {
  const { id } = useParams();
  const { p, galat } = useProfil(id);
  const [hariIni] = useState(hariIniWib);
  useJudul('Profil Anggota', p ? `${p.kode_anggota}, ${p.nama_sesuai_ktp}` : 'Anggota');

  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!p) return <Memuat />;
  const [labelAkun, warnaAkun] = AKUN[p.status_akun] ?? [p.status_akun, 'abu'];

  return (
    <div className="space-y-4">
      <section className={`${kartu} flex flex-wrap items-center gap-3`}>
        <Link
          to="/pemilik/anggota"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-muted px-3.5 text-xs font-semibold"
        >
          <ChevronLeft className="size-4" aria-hidden /> Kembali
        </Link>
        <div className="min-w-0 flex-1">
          <h2 className="font-heading text-lg font-bold wrap-break-word text-[#101828]">
            {p.nama_sesuai_ktp}
          </h2>
          <p className="text-xs text-muted-foreground">{p.kode_anggota}</p>
        </div>
        <Tag warna={warnaAkun}>Akun {labelAkun.toLowerCase()}</Tag>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Gadai aktif', p.statistik.gadai_aktif],
          ['Total gadai', p.statistik.total_gadai],
          ['Sisa pokok gadai aktif', formatRupiah(p.statistik.pokok_aktif)],
          ['Ditebus', p.statistik.ditebus],
        ].map(([label, nilai]) => (
          <div key={label} className="min-w-0 rounded-3xl bg-white p-4">
            <p className="text-xs font-medium text-[#667085]">{label}</p>
            <p className="font-heading text-xl font-bold wrap-break-word text-[#101828]">{nilai}</p>
          </div>
        ))}
      </div>

      <section className={`${kartu} space-y-3`} aria-labelledby="judul-gadai">
        <h2 id="judul-gadai" className="font-heading font-bold text-[#101828]">
          Barang gadai
        </h2>
        {p.gadai.length === 0 && (
          <p className="text-sm text-muted-foreground">Belum pernah menggadai.</p>
        )}
        <ul className="space-y-2">
          {p.gadai.map((g) => {
            const [label, warna] = statusGadai(g, hariIni);
            return (
              <li
                key={g.kode}
                className="flex flex-wrap items-center gap-3 rounded-2xl bg-muted p-3"
              >
                <span className="w-28 shrink-0 text-sm font-semibold text-[#0b5d2a]">{g.kode}</span>
                <span className="min-w-0 flex-1 text-sm wrap-break-word text-[#101828]">
                  {g.nama_barang}
                  <span className="block text-xs text-muted-foreground">
                    {formatRupiah(g.pinjaman)}, jatuh tempo {formatTanggal(g.jatuh_tempo)}
                  </span>
                </span>
                <Tag warna={warna}>{label}</Tag>
              </li>
            );
          })}
        </ul>
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Lock className="size-3.5" aria-hidden /> Data KTP dan kontak anggota hanya untuk
          Pengurus.
        </p>
      </section>
    </div>
  );
}
