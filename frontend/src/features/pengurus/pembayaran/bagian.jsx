import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Loader2, Wallet, X } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { TombolDokumen } from '@/features/anggota/TombolDokumen';
import { formatRupiah, formatTanggal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { pill, warna } from '../verifikasi/gaya';

/**
 * Potongan UI panel samping Pembayaran & Tebus (Figma P2–P8, Cek bukti transfer).
 * Penanggung jawab: Daniel.
 */

export const muat = (
  <Loader2 className="mx-auto size-6 animate-spin text-[#667085]" aria-label="Memuat" />
);

/** Kolom isian gaya Figma (rounded-xl, 44 px). */
export const masukan =
  'w-full min-h-11 rounded-xl border-[1.5px] border-[#e4e7ec] bg-white px-3 py-2.5 text-base text-[#101828] outline-none focus:border-[#059638] sm:text-sm';

/** Kerangka panel kanan: kepala GD + nama + barang, tombol tutup, isi, lalu tombol di bawah. */
export function Panel({ judul, sub, onTutup, kembali, onKembali, children, aksi, label }) {
  return (
    <section
      aria-label={label ?? judul}
      className="flex min-h-0 flex-col gap-4 rounded-3xl bg-white p-5 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#e7f6ec] text-[#0e2a1a]">
          <Wallet className="size-4.5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-[#101828]">{judul}</p>
          {sub && <p className="truncate text-xs text-[#667085]">{sub}</p>}
        </div>
        <button
          type="button"
          onClick={onTutup}
          aria-label="Tutup panel"
          className="-mt-2 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-[#f5f7f6]"
        >
          <X className="size-4.5" />
        </button>
      </div>
      {onKembali && (
        <button
          type="button"
          onClick={onKembali}
          className="-my-2 inline-flex min-h-11 items-center gap-1 self-start text-xs font-semibold text-[#059638]"
        >
          <ArrowLeft className="size-3.5" aria-hidden /> {kembali}
        </button>
      )}
      <div className="flex flex-1 flex-col gap-4">{children}</div>
      {aksi && <div className="mt-auto flex shrink-0 items-center gap-3 pt-2">{aksi}</div>}
    </section>
  );
}

export const judulLangkah = (teks) => (
  <h2 className="font-heading text-lg font-bold text-[#101828]">{teks}</h2>
);

/** Tombol sekunder teks hijau (Batal / Kembali) + tombol utama lime. */
export function TombolAksi({ kiri, onKiri, utama, onUtama, nonaktif, proses, tipe = 'lime' }) {
  return (
    <>
      {kiri && (
        <button
          type="button"
          onClick={onKiri}
          className="inline-flex min-h-11 items-center px-4 text-sm font-semibold text-[#0b5d2a]"
        >
          {kiri}
        </button>
      )}
      <button
        type="button"
        onClick={onUtama}
        disabled={nonaktif || proses}
        className={cn(pill, tipe === 'merah' ? warna.danger : warna.lime, 'flex-1')}
      >
        {proses && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {utama}
      </button>
    </>
  );
}

/** Kotak gelap "Yang akan dicatat" / "Total tebus". */
export function KotakGelap({ label, nominal, children }) {
  return (
    <div className="rounded-2xl bg-[#0e2a1a] p-4 text-white">
      <p className="text-xs text-white/80">{label}</p>
      <p className="font-heading text-3xl font-bold text-[#b6f24a]">{formatRupiah(nominal)}</p>
      {children && <div className="mt-2 text-sm text-white/90">{children}</div>}
    </div>
  );
}

/** Pilihan Tunai / Transfer. */
export function PilihMetode({ nilai, onUbah }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-xs font-semibold text-[#101828]">Metode</legend>
      <div className="grid grid-cols-2 gap-2.5">
        {[
          ['tunai', 'Tunai'],
          ['transfer', 'Transfer'],
        ].map(([v, l]) => (
          <button
            key={v}
            type="button"
            aria-pressed={nilai === v}
            onClick={() => onUbah(v)}
            className={cn(
              'min-h-11 rounded-xl border-[1.5px] text-sm font-medium',
              nilai === v
                ? 'border-[#059638] bg-[#e7f6ec] text-[#0b5d2a]'
                : 'border-[#e4e7ec] text-[#667085]',
            )}
          >
            {l}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Input rupiah (angka saja) untuk "Uang diterima". */
export function InputRupiah({ id, label, nilai, onUbah }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-semibold text-[#101828]">
        {label}
      </label>
      <input
        id={id}
        inputMode="numeric"
        autoComplete="off"
        value={nilai ? formatRupiah(nilai) : ''}
        onChange={(e) => onUbah(Number(e.target.value.replace(/\D/g, '')) || 0)}
        placeholder="Rp 0"
        className={masukan}
      />
    </div>
  );
}

/** Kotak kembalian hijau muda; merah bila uang kurang (tidak ada bayar sebagian). */
export function Kembalian({ tagihan, uang, tampilTagihan = true }) {
  const kurang = uang > 0 && uang < tagihan;
  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-2xl px-4 py-3',
        kurang ? 'bg-[#fdecec]' : 'bg-[#f0fbe6]',
      )}
    >
      <div className="flex-1">
        {tampilTagihan && <p className="text-xs text-[#667085]">Tagihan {formatRupiah(tagihan)}</p>}
        <p className="text-sm font-semibold text-[#101828]">
          {kurang ? 'Uang kurang' : 'Kembalian'}
        </p>
      </div>
      <p
        className={cn(
          'font-heading text-xl font-bold',
          kurang ? 'text-[#dc2626]' : 'text-[#101828]',
        )}
      >
        {formatRupiah(kurang ? tagihan - uang : Math.max(0, uang - tagihan))}
      </p>
    </div>
  );
}

/** Baris label ↔ nilai (kembalian, jatuh tempo baru). */
export const BarisNilai = ({ label, nilai }) => (
  <div className="flex items-center justify-between gap-3 text-sm">
    <span className="text-[#667085]">{label}</span>
    <span className="font-semibold text-[#101828]">{nilai}</span>
  </div>
);

/**
 * Modal alasan (Figma "Modal — Tolak bukti transfer" / pembatalan kuitansi).
 * @param {{ judul: string, keterangan?: string, pilihan?: string[], tombol: string,
 *   onBatal: () => void, onKirim: (alasan: string) => Promise<void> }} props
 */
export function ModalAlasan({ judul, keterangan, pilihan = [], tombol, onBatal, onKirim }) {
  const [pilih, setPilih] = useState(pilihan[0] ?? '');
  const [pesan, setPesan] = useState('');
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');
  const alasan = [pilih !== 'Lainnya' && pilih, pesan.trim()].filter(Boolean).join(': ');
  const kirim = async () => {
    setProses(true);
    setGalat('');
    try {
      await onKirim(alasan);
    } catch (err) {
      setGalat(err.message);
      setProses(false);
    }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:px-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="judul-alasan"
        className="max-h-dvh w-full max-w-110 space-y-3.5 overflow-y-auto rounded-t-3xl bg-white p-6 sm:rounded-3xl"
      >
        <h2 id="judul-alasan" className="font-heading text-xl font-bold text-[#101828]">
          {judul}
        </h2>
        {keterangan && <p className="text-sm text-[#667085]">{keterangan}</p>}
        {pilihan.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {pilihan.map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={pilih === p}
                onClick={() => setPilih(p)}
                className={cn(
                  'min-h-11 rounded-full px-3.5 text-xs font-semibold',
                  pilih === p ? warna.gelap : 'bg-[#f5f7f6] text-[#667085]',
                )}
              >
                {p}
              </button>
            ))}
          </div>
        )}
        <div>
          <label htmlFor="isi-alasan" className="mb-1.5 block text-xs font-semibold text-[#101828]">
            {pilihan.length ? 'Keterangan tambahan' : 'Alasan'}
          </label>
          <textarea
            id="isi-alasan"
            rows={3}
            maxLength={150}
            value={pesan}
            onChange={(e) => setPesan(e.target.value)}
            className={cn(masukan, 'resize-none')}
          />
          <p className="mt-1 text-xs text-[#667085]">
            Minimal 5 karakter. Alasan tercatat di jejak audit.
          </p>
        </div>
        {galat && <Alert variant="error">{galat}</Alert>}
        <div className="grid grid-cols-2 gap-2.5">
          <button type="button" onClick={onBatal} className={cn(pill, warna.soft)}>
            Batal
          </button>
          <button
            type="button"
            onClick={kirim}
            disabled={alasan.length < 5 || proses}
            className={cn(pill, warna.danger)}
          >
            {proses && <Loader2 className="size-4 animate-spin" aria-hidden />}
            {tombol}
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Layar berhasil (Figma P5 / P8): nomor kuitansi, cetak, kirim WhatsApp, lanjut, link batalkan.
 * @param {{ kode: string, anggota: string, hasil: object, tebus: boolean, kembalian?: number|null,
 *   lanjut: string, onLanjut: () => void }} props `hasil` = respons simpan bayar / tebus
 */
export function PanelBerhasil({ kode, anggota, hasil, tebus, kembalian, lanjut, onLanjut }) {
  const nominal = tebus ? hasil.biaya_tebus : hasil.nominal;
  const teksWa = encodeURIComponent(
    `KSP Cempaka: ${tebus ? 'penebusan' : 'pembayaran bunga'} ${kode} atas nama ${anggota} sebesar ${formatRupiah(nominal)} sudah tercatat. No. kuitansi ${hasil.kuitansi}.`,
  );
  return (
    <section
      aria-label={tebus ? 'Penebusan tersimpan' : 'Pembayaran tersimpan'}
      className="flex min-h-0 flex-col gap-4 rounded-3xl bg-white p-5 lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)] lg:overflow-y-auto"
    >
      <div className="flex flex-col items-center gap-2 pt-6 text-center" role="status">
        <span className="flex size-16 items-center justify-center rounded-full bg-[#e7f6ec]">
          <span className="flex size-9 items-center justify-center rounded-full bg-[#0e2a1a] text-white">
            <Check className="size-5" aria-hidden />
          </span>
        </span>
        <h2 className="font-heading text-xl font-bold text-[#101828]">
          {tebus ? 'Penebusan tersimpan' : 'Pembayaran tersimpan'}
        </h2>
        <p className="text-xs text-[#667085]">
          {hasil.kuitansi}, {formatTanggal(tebus ? hasil.tanggal_tebus : hasil.tanggal_bayar)}
        </p>
      </div>
      <div className="space-y-2.5">
        {kembalian != null && <BarisNilai label="Kembalian" nilai={formatRupiah(kembalian)} />}
        {tebus ? (
          <BarisNilai label="Status" nilai="Ditebus, transaksi ditutup" />
        ) : (
          <BarisNilai label="Jatuh tempo baru" nilai={formatTanggal(hasil.jatuh_tempo)} />
        )}
      </div>
      <div className="mt-auto flex flex-col gap-2.5 pt-4">
        <TombolDokumen
          kode={kode}
          jenis={tebus ? 'kuitansi-tebus' : 'kuitansi-bayar'}
          kuitansi={tebus ? undefined : hasil.kuitansi}
          className={cn(pill, warna.lime, 'w-full')}
        >
          Cetak kuitansi
        </TombolDokumen>
        <a
          href={`https://wa.me/?text=${teksWa}`}
          target="_blank"
          rel="noreferrer"
          className={cn(pill, warna.soft, 'w-full')}
        >
          Kirim kuitansi ke WhatsApp
        </a>
        <button
          type="button"
          onClick={onLanjut}
          className="inline-flex min-h-11 items-center justify-center text-sm font-semibold text-[#0b5d2a]"
        >
          {lanjut}
        </button>
        <Link
          to={`/pengurus/pembayaran?tab=riwayat&cari=${hasil.kuitansi}`}
          className="inline-flex min-h-11 items-center justify-center text-xs font-medium text-[#dc2626]"
        >
          Salah catat? Batalkan {tebus ? 'penebusan' : 'pembayaran'} ini
        </Link>
      </div>
    </section>
  );
}
