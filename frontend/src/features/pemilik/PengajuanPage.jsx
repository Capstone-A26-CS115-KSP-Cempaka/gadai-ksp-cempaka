import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Memuat } from '@/features/pengurus/anggota/bagian';
import { kartu } from '@/features/pengurus/verifikasi/gaya';
import { formatRupiah } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Paginasi } from '@/features/pengurus/pemantauan/Paginasi';
import { PER_HALAMAN } from '@/features/pengurus/pemantauan/halaman';
import { labelBulan, tanggalSingkat } from './format';

// Warna status mengikuti Figma P07: Selesai hijau, Ditolak merah, Diajukan biru, Diterima ungu.
const STATUS = {
  diajukan: ['Diajukan', 'bg-[#eff4ff] text-[#1d4ed8]'],
  diterima: ['Diterima', 'bg-[#f4f3ff] text-[#6941c6]'],
  selesai: ['Selesai', 'bg-[#e7f6ec] text-[#059638]'],
  ditolak: ['Ditolak', 'bg-[#fdecec] text-[#dc2626]'],
  dibatalkan: ['Dibatalkan', 'bg-[#f2f4f7] text-[#667085]'],
  kedaluwarsa: ['Kedaluwarsa', 'bg-[#f2f4f7] text-[#667085]'],
};
// Diterima = pernah lolos tinjauan (termasuk yang sudah jadi transaksi atau kedaluwarsa).
const LOLOS = ['diterima', 'selesai', 'kedaluwarsa'];

function catatan(p) {
  switch (p.status) {
    case 'selesai':
      return p.transaksi ? `Menjadi ${p.transaksi.kode}` : 'Selesai';
    case 'ditolak':
      return p.alasan_tolak ?? 'Ditolak';
    case 'diajukan':
      return 'Menunggu tinjauan';
    case 'diterima':
      return `Batas datang ${tanggalSingkat(p.batas_kedatangan)}`;
    case 'kedaluwarsa':
      return `Tidak datang sampai ${tanggalSingkat(p.batas_kedatangan)}`;
    default:
      return 'Dibatalkan anggota';
  }
}

/** Rata-rata jarak masuk → ditinjau, mis. "6 jam" atau "40 menit"; null bila belum ada. */
function rataTinjau(daftar) {
  const jarak = daftar
    .filter((p) => p.ditinjau_pada)
    .map((p) => new Date(p.ditinjau_pada) - new Date(p.diajukan_pada));
  if (!jarak.length) return null;
  const menit = Math.round(jarak.reduce((a, b) => a + b, 0) / jarak.length / 60_000);
  if (menit < 60) return `${menit} menit`;
  return menit < 48 * 60 ? `${Math.round(menit / 60)} jam` : `${Math.round(menit / 1440)} hari`;
}

const th = 'text-xs font-semibold tracking-[0.6px] text-muted-foreground uppercase';
const kolom =
  'lg:grid lg:grid-cols-[130px_minmax(0,1fr)_minmax(0,1fr)_120px_120px_minmax(0,1.2fr)] lg:items-center lg:gap-3';

/**
 * Tab Pengajuan di Transaksi Pemilik, hanya baca (Figma P07 100:4380; PRD 2.1 "Review
 * pengajuan: Lihat"). Tanpa foto, dokumen, dan KTP; detail berkas tetap khusus Pengurus.
 */
export function PengajuanTab({ daftar, galat, bulan }) {
  const [halaman, setHalaman] = useState(1);
  if (galat) return <Alert variant="error">{galat}</Alert>;
  if (!daftar) return <Memuat />;

  // `daftar` sudah disaring server untuk `bulan` (GET /pengajuan?bulan=).
  const isi = daftar;
  const jumlah = (s) => isi.filter((p) => s.includes(p.status)).length;
  const diterima = jumlah(LOLOS);
  const ditolak = jumlah(['ditolak']);
  const menunggu = jumlah(['diajukan']);
  const masuk = isi.length;
  const rata = rataTinjau(isi);
  const persen = (n) => (masuk ? (n / masuk) * 100 : 0);
  const tampil = isi.slice((halaman - 1) * PER_HALAMAN, halaman * PER_HALAMAN);

  const alasan = Object.entries(
    isi
      .filter((p) => p.status === 'ditolak')
      .reduce((a, p) => {
        const k = p.alasan_tolak?.trim() || 'Tanpa alasan';
        return { ...a, [k]: (a[k] ?? 0) + 1 };
      }, {}),
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  const alasanMaks = alasan[0]?.[1] ?? 1;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        <section className={kartu} aria-labelledby="judul-terima-tolak">
          <h2 id="judul-terima-tolak" className="font-heading font-bold text-[#101828]">
            Diterima vs ditolak, {labelBulan(bulan)}
          </h2>
          <dl className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[
              ['Masuk', masuk, 'text-[#101828]'],
              ['Diterima', diterima, 'text-[#059638]'],
              ['Ditolak', ditolak, 'text-[#dc2626]'],
              ['Menunggu', menunggu, 'text-[#2563eb]'],
            ].map(([label, n, warna]) => (
              <div key={label} className="rounded-2xl bg-muted px-3 py-2.5">
                <dt className="text-xs text-muted-foreground">{label}</dt>
                <dd className={cn('font-heading text-xl font-bold', warna)}>{n}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 flex h-2 gap-1" aria-hidden>
            {[
              [diterima, 'bg-[#059638]'],
              [ditolak, 'bg-[#dc2626]'],
              [menunggu, 'bg-[#2563eb]'],
            ]
              .filter(([n]) => n > 0)
              .map(([n, warna]) => (
                <span
                  key={warna}
                  className={cn('rounded-full', warna)}
                  style={{ width: `${persen(n)}%` }}
                />
              ))}
            {masuk === 0 && <span className="w-full rounded-full bg-muted" />}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            {masuk === 0
              ? 'Belum ada pengajuan masuk bulan ini.'
              : `${Math.round(persen(diterima))}% pengajuan diterima${
                  rata ? `, rata-rata ditinjau ${rata} setelah masuk` : ''
                }`}
          </p>
        </section>

        <section className={kartu} aria-labelledby="judul-alasan">
          <h2 id="judul-alasan" className="font-heading font-bold text-[#101828]">
            Alasan penolakan
          </h2>
          {alasan.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">Belum ada penolakan bulan ini.</p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {alasan.map(([teks, n]) => (
                <li key={teks} className="flex items-center gap-3 text-xs text-[#101828]">
                  <span className="min-w-0 flex-1 truncate" title={teks}>
                    {teks}
                  </span>
                  <span className="flex w-28 shrink-0 justify-end" aria-hidden>
                    <span
                      className="h-1.5 rounded-full bg-[#dc2626]"
                      style={{ width: `${Math.max(6, (n / alasanMaks) * 100)}%` }}
                    />
                  </span>
                  <span className="w-5 text-right font-semibold">{n}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className={kartu} aria-labelledby="judul-daftar-pengajuan">
        <h2 id="judul-daftar-pengajuan" className="mb-4 font-heading font-bold text-[#101828]">
          Daftar & status
        </h2>
        {isi.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada pengajuan pada bulan ini.</p>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border">
            <div className={cn(kolom, 'hidden h-10 border-b border-border bg-muted px-4', th)}>
              <span>No. PG</span>
              <span>Anggota</span>
              <span>Barang</span>
              <span>Diminta</span>
              <span>Status</span>
              <span>Alasan / catatan</span>
            </div>
            <ul>
              {tampil.map((p) => {
                const [label, gaya] = STATUS[p.status] ?? [p.status, 'bg-muted'];
                return (
                  <li
                    key={p.kode}
                    className={cn(
                      kolom,
                      'grid gap-1 border-b border-border px-4 py-3 text-sm last:border-0 max-sm:grid-cols-[minmax(0,1fr)]',
                    )}
                  >
                    {/* HP (Figma MP07): kode + status, nama/barang/catatan, nominal diminta. */}
                    <span className="min-w-0 sm:hidden">
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0b5d2a]">{p.kode}</span>
                        <span
                          className={cn(
                            'inline-flex items-center gap-1.5 rounded-full py-1 pr-3 pl-2.5 text-xs font-semibold',
                            gaya,
                          )}
                        >
                          <span className="size-1.5 rounded-full bg-current" aria-hidden />
                          {label}
                        </span>
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {[p.anggota?.nama_sesuai_ktp, p.nama_barang, catatan(p)]
                          .filter(Boolean)
                          .join(', ')}
                      </span>
                      <span className="block font-semibold text-[#101828]">
                        {formatRupiah(p.pinjaman_diminta)}
                      </span>
                    </span>
                    <span className="font-semibold text-[#0b5d2a] max-sm:hidden">{p.kode}</span>
                    <span className="min-w-0 truncate text-[#101828] max-sm:hidden">
                      {p.anggota?.nama_sesuai_ktp}
                    </span>
                    <span className="min-w-0 truncate text-[#101828] max-sm:hidden">
                      {p.nama_barang}
                    </span>
                    <span className="text-[#101828] max-sm:hidden">
                      {formatRupiah(p.pinjaman_diminta)}
                    </span>
                    <span className="max-sm:hidden">
                      <span
                        className={cn(
                          'inline-flex items-center gap-1.5 rounded-full py-1 pr-3 pl-2.5 text-xs font-semibold',
                          gaya,
                        )}
                      >
                        <span className="size-1.5 rounded-full bg-current" aria-hidden />
                        {label}
                      </span>
                    </span>
                    <span className="min-w-0 text-muted-foreground max-sm:hidden lg:truncate">
                      {catatan(p)}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
        {isi.length > 0 && (
          <div className="mt-3">
            <Paginasi
              halaman={halaman}
              jumlah={isi.length}
              onGanti={setHalaman}
              satuan="pengajuan"
              label="Halaman daftar pengajuan"
            />
          </div>
        )}
      </section>
    </div>
  );
}
