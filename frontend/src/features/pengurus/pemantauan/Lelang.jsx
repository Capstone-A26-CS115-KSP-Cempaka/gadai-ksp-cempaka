import { useState } from 'react';
import { Gavel, Loader2 } from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { Modal } from '@/components/ui/modal';
import { formatRupiah, formatTanggal, hariIniWib } from '@/lib/format';
import { cn } from '@/lib/utils';
import { pill, warna } from '../verifikasi/gaya';

const tandaiLelang = (kode, body) =>
  api.post(`/transaksi/${kode}/lelang`, body).then((r) => r.data.data);

/** Rincian lelang dari back-end (FR-21): kewajiban = pokok + bunga tertunggak, lalu selisih. */
export function RincianLelang({ r }) {
  const baris = [
    ['Tanggal lelang', formatTanggal(r.tanggal_lelang)],
    ['Hasil lelang', formatRupiah(r.hasil_lelang)],
    ['Pokok pinjaman', formatRupiah(r.pokok)],
    [`Bunga tertunggak (${r.bulan_tertunggak} bln)`, formatRupiah(r.bunga_tertunggak)],
    ['Kewajiban anggota', formatRupiah(r.kewajiban)],
  ];
  return (
    <div className="space-y-2 text-left">
      <dl className="space-y-1 text-sm">
        {baris.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3">
            <dt className="text-[#667085]">{k}</dt>
            <dd className="font-semibold text-[#101828]">{v}</dd>
          </div>
        ))}
      </dl>
      <Alert variant={r.selisih >= 0 ? 'success' : 'error'}>
        {r.selisih > 0
          ? `Kelebihan ${formatRupiah(r.selisih)} dikembalikan ke anggota.`
          : r.selisih < 0
            ? `Kekurangan ${formatRupiah(-r.selisih)} dari kewajiban anggota.`
            : 'Hasil lelang tepat menutup kewajiban anggota.'}
      </Alert>
    </div>
  );
}

/** Tandai gadai Siap lelang sebagai Dilelang (FR-21). `onSelesai` dipanggil saat modal ditutup. */
export function ModalLelang({ t, onTutup, onSelesai }) {
  const [tanggal, setTanggal] = useState(hariIniWib);
  const [hasil, setHasil] = useState('');
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const [rincian, setRincian] = useState(null);

  async function simpan(e) {
    e.preventDefault();
    setProses(true);
    setGalat('');
    try {
      setRincian(
        await tandaiLelang(t.kode, { tanggal_lelang: tanggal, hasil_lelang: Number(hasil) }),
      );
    } catch (err) {
      setGalat(err.details?.[0]?.message ?? err.message);
    } finally {
      setProses(false);
    }
  }

  if (rincian) {
    return (
      <Modal judul={`${t.kode} dilelang`} ikon={Gavel} onTutup={onSelesai}>
        <div className="mt-4">
          <RincianLelang r={rincian} />
        </div>
        <button type="button" onClick={onSelesai} className={cn(pill, warna.gelap, 'mt-5 w-full')}>
          Selesai
        </button>
      </Modal>
    );
  }

  const kolom =
    'min-h-11 w-full rounded-xl border-[1.5px] border-[#e4e7ec] px-3 text-base outline-none focus:border-[#059638] sm:text-sm';
  return (
    <Modal
      judul="Tandai dilelang?"
      ikon={Gavel}
      kelasIkon="bg-[#fdecec] text-[#dc2626]"
      onTutup={proses ? undefined : onTutup}
    >
      <p className="mt-2 text-sm text-[#667085]">
        {t.kode} · {t.nama_barang} milik {t.anggota.nama}. Status menjadi Dilelang dan tidak bisa
        dibayar atau ditebus lagi.
      </p>
      <form onSubmit={simpan} className="mt-4 space-y-3 text-left">
        <label className="block space-y-1.5">
          <span className="block text-xs font-semibold text-[#101828]">Tanggal lelang</span>
          <input
            type="date"
            value={tanggal}
            max={hariIniWib()}
            onChange={(e) => setTanggal(e.target.value)}
            required
            className={kolom}
          />
        </label>
        <label className="block space-y-1.5">
          <span className="block text-xs font-semibold text-[#101828]">Hasil lelang, Rp</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            value={hasil}
            onChange={(e) => setHasil(e.target.value)}
            required
            className={kolom}
          />
          {Number(hasil) > 0 && (
            <span className="block text-xs text-[#667085]">{formatRupiah(Number(hasil))}</span>
          )}
        </label>
        {galat && <Alert variant="error">{galat}</Alert>}
        <div className="grid grid-cols-2 gap-2.5 pt-2">
          <button
            type="button"
            onClick={onTutup}
            disabled={proses}
            className={cn(pill, warna.soft, 'px-3')}
          >
            Kembali
          </button>
          <button
            type="submit"
            disabled={proses || !tanggal || !(Number(hasil) > 0)}
            className={cn(pill, warna.danger, 'px-3')}
          >
            {proses && <Loader2 className="size-4 animate-spin" aria-hidden />} Simpan
          </button>
        </div>
      </form>
    </Modal>
  );
}
