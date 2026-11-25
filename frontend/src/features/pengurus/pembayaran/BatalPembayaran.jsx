import { useState } from 'react';
import { Ban, Loader2 } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { Modal } from '@/components/ui/modal';
import { formatTanggal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { pill, warna } from '../verifikasi/gaya';
import { batalkanPembayaran } from './api';

/**
 * FR-16: batalkan pembayaran yang salah dicatat. Hanya pembayaran valid terakhir di Gadai Aktif
 * (back-end menolak yang lain dengan 409); baris tetap tampil berstatus Batal.
 */
export function BatalPembayaran({ t, p, onDibatalkan }) {
  const [buka, setBuka] = useState(false);
  const [alasan, setAlasan] = useState('');
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const [hasil, setHasil] = useState(null);

  const terakhir = t.pembayaran
    .filter((x) => x.status === 'valid')
    .reduce((a, x) => (!a || x.bulan_sampai > a.bulan_sampai ? x : a), null);
  const bisa = t.status === 'gadai_aktif' && p.status === 'valid' && p.id === terakhir?.id;

  async function batal() {
    setProses(true);
    setGalat('');
    try {
      const h = await batalkanPembayaran(t.kode, p.id, alasan.trim());
      setHasil(h);
      setBuka(false);
      setAlasan('');
      onDibatalkan();
    } catch (e) {
      setGalat(e.details?.[0]?.message ?? e.message);
    } finally {
      setProses(false);
    }
  }

  return (
    <div className="space-y-2">
      {hasil && (
        <Alert variant="success">
          Pembayaran {hasil.kuitansi} dibatalkan. Jatuh tempo kembali ke{' '}
          {formatTanggal(hasil.jatuh_tempo)}.
        </Alert>
      )}
      {p.status === 'batal' && <Alert variant="error">Dibatalkan: {p.alasan_batal}</Alert>}
      {bisa && (
        <button
          type="button"
          onClick={() => {
            setGalat('');
            setBuka(true);
          }}
          className={cn(pill, 'w-full bg-[#fdecec] px-4 text-[#dc2626]')}
        >
          <Ban className="size-4" aria-hidden /> Batalkan pembayaran {p.kuitansi}
        </button>
      )}

      {buka && (
        <Modal
          judul="Batalkan pembayaran ini?"
          ikon={Ban}
          kelasIkon="bg-[#fdecec] text-[#dc2626]"
          onTutup={proses ? undefined : () => setBuka(false)}
        >
          <p className="mt-2 text-sm text-[#667085]">
            Kuitansi {p.kuitansi} (bunga bulan {p.bulan_dari}
            {p.bulan_sampai !== p.bulan_dari && `–${p.bulan_sampai}`}) ditandai Batal dan jatuh
            tempo mundur. Baris tetap tercatat di riwayat.
          </p>
          <label className="mt-4 block space-y-1.5 text-left">
            <span className="block text-xs font-semibold text-[#101828]">
              Alasan pembatalan (wajib)
            </span>
            <textarea
              rows={2}
              value={alasan}
              onChange={(e) => setAlasan(e.target.value)}
              maxLength={200}
              placeholder="Contoh: salah pilih jumlah bulan"
              className="w-full rounded-xl border-[1.5px] border-[#e4e7ec] px-3 py-2.5 text-base outline-none focus:border-[#059638] sm:text-sm"
            />
          </label>
          {galat && (
            <Alert variant="error" className="mt-3 text-left">
              {galat}
            </Alert>
          )}
          <div className="mt-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setBuka(false)}
              disabled={proses}
              className={cn(pill, warna.soft, 'px-3')}
            >
              Kembali
            </button>
            <button
              type="button"
              onClick={batal}
              disabled={proses || alasan.trim().length < 5}
              className={cn(pill, warna.danger, 'px-3')}
            >
              {proses && <Loader2 className="size-4 animate-spin" aria-hidden />} Batalkan
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
