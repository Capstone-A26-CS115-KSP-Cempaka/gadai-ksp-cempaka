import { useEffect, useState } from 'react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { useJudul } from '@/features/anggota/useJudul';
import { STATUS, TAB } from '@/features/anggota/pengajuan/status';
import { Memuat } from '@/features/pengurus/anggota/bagian';
import { kartu } from '@/features/pengurus/verifikasi/gaya';
import { formatRupiah, formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Daftar pengajuan untuk Pemilik, hanya baca (PRD 2.1 "Review pengajuan: Lihat").
 * Tanpa foto, dokumen, dan KTP; detail berkas tetap khusus Pengurus.
 */
export function PengajuanPemilikPage() {
  useJudul('Pengajuan', 'Pengajuan gadai yang masuk, hanya baca');
  const [daftar, setDaftar] = useState(null);
  const [galat, setGalat] = useState('');
  const [tab, setTab] = useState('semua');

  useEffect(() => {
    api.get('/pengajuan').then(
      (r) => setDaftar(r.data.pengajuan),
      (e) => setGalat(e.message),
    );
  }, []);

  const isi = TAB.find(([k]) => k === tab)[2];
  const tampil = daftar?.filter((p) => !isi || isi.includes(p.status));

  return (
    <section className={`${kartu} space-y-3`} aria-label="Daftar pengajuan">
      <div className="flex flex-wrap gap-1">
        {TAB.map(([k, label]) => (
          <button
            key={k}
            type="button"
            aria-pressed={tab === k}
            onClick={() => setTab(k)}
            className={cn(
              'min-h-11 rounded-full px-3.5 text-xs font-semibold',
              tab === k ? 'bg-[#0e2a1a] text-white' : 'bg-muted text-[#667085]',
            )}
          >
            {label}
          </button>
        ))}
      </div>
      {galat && <Alert variant="error">{galat}</Alert>}
      {!daftar && !galat && <Memuat />}
      {tampil?.length === 0 && (
        <p className="text-sm text-muted-foreground">Belum ada pengajuan.</p>
      )}
      {tampil?.length > 0 && (
        <ul className="overflow-hidden rounded-2xl border border-border">
          {tampil.map((p) => {
            const s = STATUS[p.status] ?? { label: p.status, kelas: 'bg-muted' };
            return (
              <li
                key={p.kode}
                className="grid gap-x-3 gap-y-1 border-b border-border px-4 py-3 text-sm last:border-0 sm:grid-cols-[120px_1fr_130px_110px] sm:items-center"
              >
                <span className="font-semibold text-[#0b5d2a]">{p.kode}</span>
                <span className="min-w-0 wrap-break-word text-[#101828]">
                  {p.nama_barang}
                  <span className="block text-xs text-muted-foreground">
                    {p.anggota?.nama_sesuai_ktp}, {formatTanggalJam(p.diajukan_pada)}
                  </span>
                  {p.alasan_tolak && (
                    <span className="block text-xs text-destructive">Alasan: {p.alasan_tolak}</span>
                  )}
                </span>
                <span className="font-medium">{formatRupiah(p.pinjaman_diminta)}</span>
                <span
                  className={cn('w-fit rounded-full px-2.5 py-1 text-xs font-semibold', s.kelas)}
                >
                  {s.label}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
