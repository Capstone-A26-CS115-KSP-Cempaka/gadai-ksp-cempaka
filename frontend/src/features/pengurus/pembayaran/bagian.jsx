import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Banknote, ChevronRight, Gem, Landmark, Loader2 } from 'lucide-react';
import { Alert } from '@/components/ui/alert';
import { TombolDokumen } from '@/features/anggota/TombolDokumen';
import { formatRupiah, formatTanggal } from '@/lib/format';
import { cn } from '@/lib/utils';
import { KepalaAlur, NotaHasil } from '../alur';
import { pill, warna } from '../verifikasi/gaya';
import { teksBulan } from './hitung';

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

/**
 * Kerangka satu langkah alur (Figma S-17..S-25): pill kembali + stepper, strip transaksi
 * (ikon, GD · nama, barang · pokok, chip), lalu kartu tengah berisi langkah dan tombol.
 * @param {{ judul: string, sub?: string, chip?: string, chipMerah?: boolean, tanpaStrip?: boolean,
 *   onTutup: () => void, kembali?: string,
 *   onKembali?: () => void, langkah?: string[], aktif?: number, lebar?: boolean,
 *   children: any, aksi?: any, label?: string }} props lebar = kartu penuh (cek bukti 2 kolom)
 */
export function Panel({
  judul,
  sub,
  chip,
  chipMerah,
  tanpaStrip,
  onTutup,
  kembali,
  onKembali,
  langkah,
  aktif,
  lebar,
  children,
  aksi,
  label,
}) {
  return (
    <div className="space-y-4">
      <KepalaAlur
        label={onKembali ? kembali : 'Daftar tagihan'}
        onKembali={onKembali ?? onTutup}
        langkah={langkah}
        aktif={aktif}
      />
      {!lebar && !tanpaStrip && (
        <div className="mx-auto flex w-full max-w-155 items-center gap-3 rounded-3xl bg-white px-4 py-3.5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#e7f6ec] text-[#0b5d2a]">
            <Gem className="size-4.5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[#101828]">{judul}</p>
            {sub && <p className="truncate text-xs text-[#667085]">{sub}</p>}
            {chip && (
              <span
                className={cn(
                  'mt-1 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold sm:hidden',
                  chipMerah ? 'bg-[#fdecec] text-[#dc2626]' : 'bg-[#e8f0fe] text-[#2563eb]',
                )}
              >
                <span className="size-1.5 rounded-full bg-current" aria-hidden />
                {chip}
              </span>
            )}
          </div>
          {chip && (
            <span
              className={cn(
                'hidden shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold sm:inline-flex',
                chipMerah ? 'bg-[#fdecec] text-[#dc2626]' : 'bg-[#e8f0fe] text-[#2563eb]',
              )}
            >
              {!chipMerah && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
              {chip}
            </span>
          )}
        </div>
      )}
      <section
        aria-label={label ?? judul}
        className={cn(
          'flex flex-col gap-4',
          !lebar && 'mx-auto w-full max-w-155 rounded-3xl bg-white p-5 sm:p-6',
        )}
      >
        {children}
        {aksi && (
          <div className="flex flex-wrap items-center justify-end gap-2.5 max-sm:flex-col max-sm:items-stretch">
            {aksi}
          </div>
        )}
      </section>
    </div>
  );
}

export const judulLangkah = (teks) => (
  <h2 className="font-heading text-xl font-bold text-[#101828]">{teks}</h2>
);

/** Tombol sekunder abu (Batal / Kembali) + tombol utama lime. */
/** ikonUtama: ikon di kanan teks tombol utama (bawaan ›; null = tanpa ikon). */
export function TombolAksi({
  kiri,
  onKiri,
  utama,
  onUtama,
  nonaktif,
  proses,
  tipe = 'lime',
  ikonUtama,
}) {
  return (
    <>
      {kiri && (
        // Di HP tombol kiri disembunyikan: tombol kembali sudah ada di strip langkah (Figma MS-19..24).
        <button type="button" onClick={onKiri} className={cn(pill, warna.soft, 'max-sm:hidden')}>
          {kiri}
        </button>
      )}
      <button
        type="button"
        onClick={onUtama}
        disabled={nonaktif || proses}
        className={cn(pill, tipe === 'merah' ? warna.danger : warna.lime, 'max-sm:h-12')}
      >
        {proses && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {utama}
        {ikonUtama ?? (!proses && <ChevronRight className="size-4" aria-hidden />)}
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

/** Pilihan Tunai / Transfer (Figma S-18 "Bagaimana anggota membayar?"). */
export function PilihMetode({ nilai, onUbah }) {
  return (
    <fieldset>
      <legend className="mb-3 font-heading text-xl font-bold text-[#101828]">
        Bagaimana anggota membayar?
      </legend>
      <div className="grid grid-cols-2 gap-3">
        {[
          ['tunai', 'Tunai', Banknote],
          ['transfer', 'Transfer', Landmark],
        ].map(([v, l, Ikon]) => (
          <button
            key={v}
            type="button"
            aria-pressed={nilai === v}
            onClick={() => onUbah(v)}
            className={cn(
              'flex min-h-14 items-center gap-3 rounded-2xl border-[1.5px] px-4 text-left font-semibold text-[#101828]',
              nilai === v
                ? 'border-[#059638] bg-[#e7f6ec]'
                : 'border-[#e4e7ec] bg-white hover:bg-[#f5f7f6]',
            )}
          >
            <span className="flex size-8 items-center justify-center rounded-full bg-white text-[#0b5d2a]">
              <Ikon className="size-4" aria-hidden />
            </span>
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
        kurang ? 'bg-[#fdecec]' : 'bg-[#e7f6ec]',
      )}
    >
      <div className="flex-1">
        {tampilTagihan && <p className="text-xs text-[#667085]">Tagihan {formatRupiah(tagihan)}</p>}
        <p className="text-sm text-[#101828]">{kurang ? 'Uang kurang' : 'Kembalian'}</p>
      </div>
      <p
        className={cn(
          'font-heading text-xl font-bold',
          kurang ? 'text-[#dc2626]' : 'text-[#0b5d2a]',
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
 * Nota berhasil (Figma S-21 / S-25): no. kuitansi, cetak, kirim WhatsApp, lanjut, link batalkan.
 * @param {{ kode: string, anggota: string, hasil: object, tebus: boolean, kembalian?: number|null,
 *   lanjut: string, onLanjut: () => void }} props `hasil` = respons simpan bayar / tebus
 */
export function PanelBerhasil({ kode, anggota, hasil, tebus, kembalian, lanjut, onLanjut }) {
  const nominal = tebus ? hasil.biaya_tebus : hasil.nominal;
  const teksWa = encodeURIComponent(
    `KSP Cempaka: ${tebus ? 'penebusan' : 'pembayaran bunga'} ${kode} atas nama ${anggota} sebesar ${formatRupiah(nominal)} sudah tercatat. No. kuitansi ${hasil.kuitansi}.`,
  );
  const kelasPutih = cn(pill, 'flex-1 bg-white text-[#101828] hover:bg-[#f5f7f6]');
  return (
    <NotaHasil
      judul={tebus ? 'Penebusan tersimpan' : 'Pembayaran tersimpan'}
      sub={
        tebus
          ? `${anggota}, barang ditebus, transaksi ditutup`
          : `${anggota}, bunga bulan ${teksBulan(hasil.bulan_dari, hasil.bulan_sampai)} dibayar`
      }
      baris={[
        ['No. kuitansi', hasil.kuitansi, 'font-semibold'],
        ['Tanggal', formatTanggal(tebus ? hasil.tanggal_tebus : hasil.tanggal_bayar)],
        ...(kembalian != null ? [['Kembalian', formatRupiah(kembalian)]] : []),
        tebus ? ['Status', 'Ditebus'] : ['Jatuh tempo baru', formatTanggal(hasil.jatuh_tempo)],
      ]}
      aksi={
        <div className="flex w-full flex-col gap-2.5">
          <div className="flex gap-2.5">
            <div className="flex-1 [&>span]:w-full">
              <TombolDokumen
                kode={kode}
                jenis={tebus ? 'kuitansi-tebus' : 'kuitansi-bayar'}
                kuitansi={tebus ? undefined : hasil.kuitansi}
                className={cn(kelasPutih, 'w-full flex-none')}
              >
                Cetak kuitansi
              </TombolDokumen>
            </div>
            <a
              href={`https://wa.me/?text=${teksWa}`}
              target="_blank"
              rel="noreferrer"
              className={kelasPutih}
            >
              Kirim via WhatsApp
            </a>
          </div>
          <button type="button" onClick={onLanjut} className={cn(pill, warna.lime, 'w-full')}>
            {lanjut}
          </button>
          <Link
            to={`/pengurus/pembayaran?tab=riwayat&cari=${hasil.kuitansi}`}
            className="inline-flex min-h-11 items-center justify-center text-xs font-semibold text-white"
          >
            Salah catat? Batalkan {tebus ? 'penebusan' : 'pembayaran'} ini
          </Link>
        </div>
      }
    />
  );
}
