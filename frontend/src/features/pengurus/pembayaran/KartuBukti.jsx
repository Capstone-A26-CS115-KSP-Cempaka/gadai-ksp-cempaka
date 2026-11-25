import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleAlert, CircleCheck, Inbox, Loader2 } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { formatRupiah, formatTanggal, formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';
import { FotoKtp } from '../verifikasi/FotoKtp';
import { kartu, pill, warna } from '../verifikasi/gaya';
import { ambilBuktiMenunggu, verifikasiBukti } from './api';

/**
 * Verifikasi bukti transfer di formulir yang sama dengan pencatatan (FR-48).
 * Terima = back-end langsung mencatat bunga / penebusan. Penanggung jawab: Daniel.
 */

const teksJenis = (b) =>
  b.jenis === 'tebus'
    ? 'Penebusan'
    : `Bunga bulan ${b.bulan_dari === b.bulan_sampai ? b.bulan_dari : `${b.bulan_dari}–${b.bulan_sampai}`}`;

/**
 * @param {{ b: object, onSelesai: (hasil: { status: 'diterima'|'ditolak', hasil?: object }) => void }} props
 */
export function KartuBukti({ b, onSelesai }) {
  const [tolak, setTolak] = useState(false);
  const [alasan, setAlasan] = useState('');
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');

  const kirim = async (body) => {
    setProses(true);
    setGalat('');
    try {
      onSelesai(await verifikasiBukti(b.id, body));
    } catch (err) {
      setGalat(err.message);
      setProses(false);
    }
  };

  return (
    <section
      aria-label="Bukti transfer menunggu verifikasi"
      className="space-y-3 rounded-2xl border-[1.5px] border-[#2563eb]/30 bg-[#eff4ff] p-4"
    >
      <div>
        <p className="text-sm font-semibold text-[#101828]">Bukti transfer menunggu verifikasi</p>
        <p className="text-xs text-[#667085]">
          {b.kode} · diunggah {formatTanggalJam(b.diunggah_pada)}
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <FotoKtp
          berkasId={b.berkas_id}
          label="Foto bukti transfer"
          kosong="Gambar bukti tidak ditemukan."
        />
        <dl className="space-y-2 text-sm">
          {[
            ['Untuk', teksJenis(b)],
            ['Tanggal transfer', formatTanggal(b.tanggal_transfer)],
            [
              'Rekening tujuan',
              `${b.rekening_tujuan.bank} · ${b.rekening_tujuan.nomor} · a.n. ${b.rekening_tujuan.atas_nama}`,
            ],
            ['Tagihan', formatRupiah(b.nominal_tagihan)],
            ['Ditransfer', formatRupiah(b.nominal_transfer)],
            ...(b.catatan ? [['Catatan anggota', b.catatan]] : []),
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-[#667085]">{k}</dt>
              <dd className="font-medium break-words text-[#101828]">{v}</dd>
            </div>
          ))}
          <p
            className={cn(
              'flex items-center gap-1.5 text-xs font-semibold',
              b.cocok ? 'text-[#067647]' : 'text-[#dc2626]',
            )}
          >
            {b.cocok ? (
              <CircleCheck className="size-4" aria-hidden />
            ) : (
              <CircleAlert className="size-4" aria-hidden />
            )}
            {b.cocok
              ? 'Nominal sesuai tagihan'
              : 'Nominal tidak sama dengan tagihan: tolak bukti ini'}
          </p>
        </dl>
      </div>

      {tolak && (
        <div className="space-y-1">
          <label htmlFor="alasan-tolak" className="block text-xs font-semibold text-[#101828]">
            Alasan penolakan
          </label>
          <textarea
            id="alasan-tolak"
            rows={2}
            maxLength={200}
            value={alasan}
            onChange={(e) => setAlasan(e.target.value)}
            placeholder="Contoh: Nominal transfer kurang dari tagihan."
            className="w-full rounded-xl border-[1.5px] border-[#e4e7ec] bg-white px-3 py-2.5 text-base outline-none focus:border-[#059638] sm:text-sm"
          />
          <p className="text-xs text-[#667085]">Minimal 5 karakter. Alasan dikirim ke anggota.</p>
        </div>
      )}
      {galat && <Alert variant="error">{galat}</Alert>}

      <div className="grid grid-cols-2 gap-2.5">
        {tolak ? (
          <>
            <button
              type="button"
              disabled={proses}
              onClick={() => setTolak(false)}
              className={cn(pill, warna.soft, 'px-3')}
            >
              Batal
            </button>
            <button
              type="button"
              disabled={proses || alasan.trim().length < 5}
              onClick={() => kirim({ aksi: 'tolak', alasan: alasan.trim() })}
              className={cn(pill, warna.danger, 'px-3')}
            >
              {proses && <Loader2 className="size-4 animate-spin" aria-hidden />} Tolak bukti
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              disabled={proses}
              onClick={() => setTolak(true)}
              className={cn(pill, warna.soft, 'px-3')}
            >
              Tolak
            </button>
            <button
              type="button"
              disabled={proses || !b.cocok}
              onClick={() => kirim({ aksi: 'terima' })}
              className={cn(pill, warna.lime, 'px-3')}
            >
              {proses && <Loader2 className="size-4 animate-spin" aria-hidden />} Terima & catat
            </button>
          </>
        )}
      </div>
    </section>
  );
}

/** Penanda "Bukti menunggu (n)" berisi tautan ke transaksinya. `segar` berubah → muat ulang. */
export function DaftarBuktiMenunggu({ kodeAktif, segar }) {
  const [hasil, setHasil] = useState(null);
  useEffect(() => {
    let usang = false;
    ambilBuktiMenunggu().then(
      (d) => !usang && setHasil({ d }),
      (e) => !usang && setHasil({ galat: e.message }),
    );
    return () => {
      usang = true;
    };
  }, [segar]);

  if (!hasil?.d?.length && !hasil?.galat) return null;
  return (
    <section className={cn(kartu, 'space-y-2 py-4')} aria-label="Bukti transfer menunggu">
      <p className="flex items-center gap-2 text-sm font-semibold text-[#101828]">
        <Inbox className="size-4 text-[#2563eb]" aria-hidden /> Bukti menunggu
        {hasil.d && (
          <span className="rounded-full bg-[#dc2626] px-2 text-xs text-white">
            {hasil.d.length}
          </span>
        )}
      </p>
      {hasil.galat && <p className="text-xs text-destructive">{hasil.galat}</p>}
      {hasil.d && (
        <ul className="flex gap-2 overflow-x-auto pb-1">
          {hasil.d.map((b) => (
            <li key={b.id} className="shrink-0">
              <Link
                to={`/pengurus/pembayaran/${b.transaksi.kode}`}
                aria-current={b.transaksi.kode === kodeAktif}
                className={cn(
                  'flex min-h-11 flex-col justify-center rounded-2xl border-[1.5px] px-3 py-1.5 text-xs',
                  b.transaksi.kode === kodeAktif
                    ? 'border-[#059638] bg-[#e7f6ec]'
                    : 'border-transparent bg-[#f5f7f6] hover:bg-[#eceeed]',
                )}
              >
                <span className="font-semibold text-[#101828]">
                  {b.transaksi.kode} · {b.jenis === 'tebus' ? 'Tebus' : 'Bunga'}
                </span>
                <span className="text-[#667085]">
                  {b.transaksi.anggota} · {formatRupiah(b.nominal_transfer)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
