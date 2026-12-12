import { useCallback } from 'react';
import { ambilGambarBukti } from '@/api/gadai';
import { formatRupiah, formatTanggal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Gambar } from '../Gambar';
import { teksBulan } from './status';
import { TeksUtuh } from '../TeksUtuh';

/**
 * Riwayat bukti transfer satu gadai: status, alasan tolak, kuitansi (FR-49), dipakai A11.
 * Modul: anggota · Penanggung jawab: Hafizh
 */

const STATUS = {
  menunggu: { label: 'Menunggu', kelas: 'bg-warning/10 text-warning' },
  diterima: { label: 'Diterima', kelas: 'bg-success/10 text-success' },
  ditolak: { label: 'Ditolak', kelas: 'bg-destructive/10 text-destructive' },
};

const keterangan = (b) => (b.jenis === 'tebus' ? 'Tebus' : `Bunga bulan ke-${teksBulan(b)}`);

function GambarBukti({ id, kode }) {
  const ambil = useCallback((signal) => ambilGambarBukti(id, signal), [id]);
  return <Gambar ambil={ambil} alt={`Bukti ${kode}`} className="h-36 w-full bg-background" pas />;
}

/** @param {{ bukti: object[] }} props item dari GET /bukti-bayar, terbaru dulu */
export function RiwayatBukti({ bukti }) {
  if (!bukti.length) {
    return <p className="mt-3 text-sm text-muted-foreground">Belum ada bukti transfer.</p>;
  }
  return (
    <ul className="mt-3 space-y-2">
      {bukti.map((b) => (
        <li key={b.id} className="space-y-1 rounded-xl bg-background p-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-success">{b.kode}</span>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold',
                STATUS[b.status].kelas,
              )}
            >
              <span className="size-1.5 rounded-full bg-current" aria-hidden />
              {STATUS[b.status].label}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            <TeksUtuh>
              {`${formatTanggal(b.tanggal_transfer)}, ${keterangan(b)}, ${formatRupiah(b.nominal_transfer)}`}
            </TeksUtuh>
          </p>
          {b.sumber === 'loket' && <p className="text-xs">Dicatat di kantor</p>}
          {b.status === 'ditolak' && b.alasan_tolak && (
            <p className="text-xs wrap-break-word text-destructive">Alasan: {b.alasan_tolak}</p>
          )}
          {b.kode_kuitansi && (
            <p className="text-xs">
              Kuitansi <span className="whitespace-nowrap">{b.kode_kuitansi}</span>
            </p>
          )}
          {b.pembayaran_dibatalkan && (
            <p className="text-xs text-destructive">
              {b.jenis === 'tebus'
                ? 'Penebusan dari bukti ini dibatalkan pengurus. Gadai aktif kembali.'
                : 'Pembayaran dari bukti ini dibatalkan pengurus. Lihat alasannya di riwayat pembayaran.'}
            </p>
          )}
          <GambarBukti id={b.id} kode={b.kode} />
        </li>
      ))}
    </ul>
  );
}
