import { useState } from 'react';
import { ambilGambarBukti } from '@/api/gadai';
import { formatRupiah, formatTanggal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { teksBulan } from './status';

/**
 * Riwayat bukti transfer satu gadai: status, alasan tolak, kuitansi (FR-49), dipakai A11 & A15.
 * Modul: anggota · Penanggung jawab: Hafizh
 */

const STATUS = {
  menunggu: { label: 'Menunggu', kelas: 'bg-warning/10 text-warning' },
  diterima: { label: 'Diterima', kelas: 'bg-success/10 text-success' },
  ditolak: { label: 'Ditolak', kelas: 'bg-destructive/10 text-destructive' },
};

const keterangan = (b) => (b.jenis === 'tebus' ? 'Tebus' : `Bunga bulan ke-${teksBulan(b)}`);

/** @param {{ bukti: object[] }} props item dari GET /bukti-bayar, terbaru dulu */
export function RiwayatBukti({ bukti }) {
  const [galat, setGalat] = useState(null);

  // Gambar perlu token, jadi diambil lebih dulu lalu dibuka dari blob lokal (tanpa URL publik).
  // Tab dibuka sebelum menunggu server supaya tidak diblokir pemblokir pop-up.
  const bukaGambar = async (id) => {
    setGalat(null);
    const tab = window.open('', '_blank');
    if (!tab) return setGalat('Izinkan pop-up di browser untuk melihat gambar.');
    try {
      const alamat = URL.createObjectURL(await ambilGambarBukti(id));
      tab.location.href = alamat;
      setTimeout(() => URL.revokeObjectURL(alamat), 60_000);
    } catch {
      tab.close();
      setGalat('Gambar gagal dibuka. Coba lagi.');
    }
  };

  if (!bukti.length) {
    return <p className="mt-3 text-sm text-muted-foreground">Belum ada bukti transfer.</p>;
  }
  return (
    <>
      <ul className="mt-3 space-y-2">
        {bukti.map((b) => (
          <li key={b.id} className="space-y-1 rounded-xl bg-muted p-3 text-sm">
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
              {formatTanggal(b.tanggal_transfer)} · {keterangan(b)} ·{' '}
              {formatRupiah(b.nominal_transfer)}
            </p>
            {b.status === 'ditolak' && b.alasan_tolak && (
              <p className="text-xs break-words text-destructive">Alasan: {b.alasan_tolak}</p>
            )}
            {b.kode_kuitansi && <p className="text-xs">Kuitansi {b.kode_kuitansi}</p>}
            <button
              type="button"
              onClick={() => bukaGambar(b.id)}
              aria-label={`Lihat gambar bukti ${b.kode}`}
              className="min-h-9 text-xs font-semibold underline"
            >
              Lihat gambar
            </button>
          </li>
        ))}
      </ul>
      {galat && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {galat}
        </p>
      )}
    </>
  );
}
