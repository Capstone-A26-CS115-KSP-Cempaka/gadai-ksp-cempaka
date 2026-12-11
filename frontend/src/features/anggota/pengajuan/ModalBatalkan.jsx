import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { batalkanPengajuan } from '@/api/pengajuan';
import { formatRupiah } from '@/lib/format';
import { KepalaKonfirmasi, Ringkasan, kelasAbu } from '../Alur';
import { STATUS } from './status';

/**
 * Konfirmasi batalkan pengajuan (FR-35). Penanggung jawab: Hafizh.
 * Dipakai di Pengajuan Saya dan Detail Pengajuan.
 * @param {{ pengajuan: { kode: string, nama_barang: string, pinjaman_diminta: number, status: string },
 *   onTutup: () => void, onBerhasil: () => void }} props
 */
export function ModalBatalkan({ pengajuan: p, onTutup, onBerhasil }) {
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState(null);

  useEffect(() => {
    const tutup = (e) => e.key === 'Escape' && !proses && onTutup();
    window.addEventListener('keydown', tutup);
    return () => window.removeEventListener('keydown', tutup);
  }, [proses, onTutup]);

  const batalkan = async () => {
    setProses(true);
    setGalat(null);
    try {
      await batalkanPengajuan(p.kode);
      onBerhasil();
    } catch (err) {
      setGalat(err.message);
      setProses(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Batalkan pengajuan ${p.kode}`}
        className="w-full max-w-125 space-y-4 rounded-3xl bg-background p-5 sm:p-6"
      >
        <KepalaKonfirmasi
          spot="spot-kuitansi"
          judul={`Batalkan pengajuan ${p.kode}?`}
          sub="Cek sekali lagi. Pengajuan yang dibatalkan tidak bisa dilanjutkan."
        />
        <Ringkasan
          baris={[
            ['Barang', p.nama_barang],
            ['Pinjaman diminta', formatRupiah(p.pinjaman_diminta), 'font-semibold'],
            ['Status sekarang', STATUS[p.status]?.label ?? p.status, 'text-[#2563eb]'],
          ]}
        />
        <div className="rounded-2xl bg-destructive/10 p-4">
          <p className="text-xs font-semibold tracking-[0.6px] text-destructive uppercase">
            Setelah ini
          </p>
          <ul className="mt-2 space-y-1.5 text-sm">
            {[
              'Status berubah menjadi Dibatalkan oleh Anda',
              'Kuota pengajuan aktif Anda bertambah satu',
            ].map((b) => (
              <li key={b} className="flex gap-2">
                <Check className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
                {b}
              </li>
            ))}
          </ul>
        </div>
        {galat && <Alert variant="error">{galat}</Alert>}
        <div className="flex flex-wrap justify-between gap-3">
          <button type="button" onClick={onTutup} disabled={proses} className={kelasAbu} autoFocus>
            Kembali periksa
          </button>
          <button
            type="button"
            onClick={batalkan}
            disabled={proses}
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-destructive px-6 text-sm font-semibold text-white hover:brightness-95 disabled:opacity-60"
          >
            <X className="size-4" aria-hidden />
            {proses ? 'Membatalkan…' : 'Ya, batalkan'}
          </button>
        </div>
      </div>
    </div>
  );
}
