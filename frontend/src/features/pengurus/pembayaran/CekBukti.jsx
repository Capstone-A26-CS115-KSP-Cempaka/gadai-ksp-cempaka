import { useEffect, useState } from 'react';
import {
  CircleAlert,
  CircleCheck,
  ExternalLink,
  FileText,
  Loader2,
  Maximize2,
  RotateCw,
  X,
} from 'lucide-react';
import { api } from '@/api/axios';
import { Alert } from '@/components/ui/alert';
import { formatRupiah, formatTanggal, hariIniWib } from '@/lib/format';
import { cn } from '@/lib/utils';
import { pill, warna } from '../verifikasi/gaya';
import { namaCocok } from './hitung';

/**
 * Cek bukti transfer (Figma P4t, juga panel tab Verifikasi transfer): foto bukti besar + daftar
 * "Di bukti ↔ Di sistem". Nominal beda = merah dan simpan dimatikan (tidak ada bayar sebagian);
 * nama pengirim beda = kuning, peringatan saja. Simpan aktif setelah dana dipastikan di mutasi
 * dan jam mutasi diisi. Penanggung jawab: Daniel.
 */

/** Foto bukti: dari berkas privat (bukti aplikasi anggota) atau berkas lokal (difoto di loket). */
function FotoBukti({ berkasId, url: urlLokal }) {
  const [url, setUrl] = useState(urlLokal ?? null);
  const [galat, setGalat] = useState('');
  const [putar, setPutar] = useState(0);
  const [besar, setBesar] = useState(false);
  const [pdf, setPdf] = useState(false);

  useEffect(() => {
    if (urlLokal || !berkasId) return;
    let objek;
    let batal = false;
    api.get(`/berkas/${berkasId}`, { responseType: 'blob' }).then(
      ({ data }) => {
        if (batal) return;
        objek = URL.createObjectURL(data);
        setPdf(data.type === 'application/pdf');
        setUrl(objek);
      },
      (e) => !batal && setGalat(e.message),
    );
    return () => {
      batal = true;
      if (objek) URL.revokeObjectURL(objek);
    };
  }, [berkasId, urlLokal]);

  // Bukti transfer boleh PDF (anggota): dibuka di tab baru, tanpa perbesar/putar.
  if (pdf) {
    return (
      <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-2xl bg-[#e9edeb] sm:h-72">
        <FileText className="size-10 text-[#667085]" aria-hidden />
        <p className="text-sm font-semibold text-[#101828]">Bukti transfer (PDF)</p>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className={cn(pill, warna.soft, 'h-11 px-4 text-xs')}
        >
          <ExternalLink className="size-3.5" aria-hidden /> Buka PDF
        </a>
      </div>
    );
  }

  const gambar = (kelas) => (
    <img
      src={url}
      alt="Foto bukti transfer"
      style={{ transform: `rotate(${putar}deg)` }}
      className={cn('object-contain transition-transform', kelas)}
    />
  );
  return (
    <div className="flex flex-col gap-2">
      <div className="flex h-64 items-center justify-center overflow-hidden rounded-2xl bg-[#e9edeb] sm:h-72">
        {url ? (
          gambar('max-h-full max-w-full')
        ) : galat ? (
          <p className="px-4 text-center text-xs text-[#dc2626]">{galat}</p>
        ) : (
          <Loader2 className="size-6 animate-spin text-[#667085]" aria-label="Memuat foto bukti" />
        )}
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={!url}
          onClick={() => setBesar(true)}
          className={cn(pill, warna.soft, 'h-11 flex-1 px-3 text-xs')}
        >
          <Maximize2 className="size-3.5" aria-hidden /> Perbesar
        </button>
        <button
          type="button"
          disabled={!url}
          onClick={() => setPutar((p) => (p + 90) % 360)}
          className={cn(pill, warna.soft, 'h-11 flex-1 px-3 text-xs')}
        >
          <RotateCw className="size-3.5" aria-hidden /> Putar
        </button>
      </div>
      {besar && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Foto bukti transfer diperbesar"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
          onClick={() => setBesar(false)}
        >
          <button
            type="button"
            aria-label="Tutup"
            className="absolute top-3 right-3 inline-flex size-11 items-center justify-center rounded-full bg-white/90"
          >
            <X className="size-5" />
          </button>
          {gambar('max-h-full max-w-full')}
        </div>
      )}
    </div>
  );
}

const nada = {
  cocok: 'border-b border-[#e4e7ec]',
  merah: 'rounded-xl bg-[#fdecec] px-3',
  kuning: 'rounded-xl bg-[#fff4e5] px-3',
};
function Baris({ label, nilai, status, catatan }) {
  return (
    <div className={cn('flex min-h-12 items-center gap-3 py-2', nada[status])}>
      <span className="flex-1 text-sm text-[#667085]">{label}</span>
      <span className="text-right">
        <span
          className={cn(
            'block text-sm font-semibold',
            status === 'merah'
              ? 'text-[#dc2626]'
              : status === 'kuning'
                ? 'text-[#b54708]'
                : 'text-[#101828]',
          )}
        >
          {nilai}
        </span>
        {catatan && (
          <span
            className={cn(
              'block text-xs',
              status === 'merah' ? 'text-[#dc2626]' : 'text-[#b54708]',
            )}
          >
            {catatan}
          </span>
        )}
      </span>
      {status === 'cocok' ? (
        <CircleCheck className="size-4.5 shrink-0 text-[#101828]" aria-label="Cocok" />
      ) : (
        <CircleAlert
          className={cn(
            'size-4.5 shrink-0',
            status === 'merah' ? 'text-[#dc2626]' : 'text-[#b54708]',
          )}
          aria-label="Perlu dicek"
        />
      )}
    </div>
  );
}

/**
 * @param {{
 *   foto: { berkasId?: number, url?: string },
 *   bukti: { nominal: number, rekening: { bank: string, nomor: string }, tanggal: string,
 *     pengirim?: string|null, noRef?: string|null },
 *   sistem: { nominal: number, rekening: { bank: string, nomor: string }, tanggalGadai: string,
 *     anggota: string },
 *   catatan?: string|null,
 *   labelTerima: string, proses: boolean, galat?: string,
 *   onTerima: (jamMutasi: string) => void, onTolak: () => void, onMintaUlang: () => void,
 * }} props
 */
export function CekBukti({
  foto,
  bukti,
  sistem,
  catatan,
  labelTerima,
  proses,
  galat,
  onTerima,
  onTolak,
  onMintaUlang,
}) {
  const [mutasi, setMutasi] = useState(false);
  const [jam, setJam] = useState('');

  const selisih = bukti.nominal - sistem.nominal;
  const tanggalSah = bukti.tanggal <= hariIniWib() && bukti.tanggal >= sistem.tanggalGadai;
  const rekeningSama = bukti.rekening.nomor === sistem.rekening.nomor;
  const pengirimSama = namaCocok(bukti.pengirim, sistem.anggota);
  const baris = [
    {
      label: 'Nominal',
      nilai: formatRupiah(bukti.nominal),
      status: selisih ? 'merah' : 'cocok',
      catatan: selisih ? `tagihan ${formatRupiah(sistem.nominal)}` : null,
    },
    {
      label: 'Rekening',
      nilai: bukti.rekening.nomor,
      status: rekeningSama ? 'cocok' : 'merah',
      catatan: rekeningSama ? null : `rekening koperasi ${sistem.rekening.nomor}`,
    },
    {
      label: 'Tanggal',
      nilai: formatTanggal(bukti.tanggal),
      status: tanggalSah ? 'cocok' : 'merah',
      catatan: tanggalSah ? null : 'di luar masa gadai / setelah hari ini',
    },
    {
      label: 'Pengirim',
      nilai: bukti.pengirim || 'Tidak diisi',
      status: pengirimSama ? 'cocok' : 'kuning',
      catatan: pengirimSama ? null : 'beda dengan nama anggota',
    },
  ];
  const cocok = baris.filter((b) => b.status === 'cocok').length;
  // Nominal, rekening, atau tanggal salah = bukti tidak bisa diterima; nama beda hanya peringatan.
  const ditolak = baris.some((b) => b.status === 'merah');
  const siap = !ditolak && mutasi && /^\d{2}:\d{2}$/.test(jam);

  return (
    <div className="@container flex flex-col gap-4">
      <div className="flex items-center">
        <h2 className="flex-1 font-heading text-lg font-bold text-[#101828]">Cek bukti transfer</h2>
      </div>
      <div className="grid grid-cols-1 gap-4 @xl:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
        <FotoBukti berkasId={foto.berkasId} url={foto.url} />
        <div>
          <p
            className={cn(
              'mb-1 flex items-center gap-1.5 text-sm font-semibold',
              cocok === 4 ? 'text-[#067647]' : 'text-[#dc2626]',
            )}
          >
            {cocok === 4 ? (
              <CircleCheck className="size-4" aria-hidden />
            ) : (
              <CircleAlert className="size-4" aria-hidden />
            )}
            {cocok === 4
              ? '4 dari 4 data cocok'
              : `${4 - cocok} data perlu dicek (${cocok} dari 4 cocok)`}
          </p>
          <p className="mb-1 text-xs text-[#667085]">Di bukti dibandingkan dengan di sistem</p>
          <div className="space-y-1.5">
            {baris.map((b) => (
              <Baris key={b.label} {...b} />
            ))}
          </div>
          {bukti.noRef && <p className="mt-2 text-xs text-[#667085]">No. ref {bukti.noRef}</p>}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#f5f7f6] px-4 py-3">
        <label className="flex min-h-11 flex-1 items-center gap-3 text-sm font-semibold text-[#101828]">
          <input
            type="checkbox"
            checked={mutasi}
            disabled={ditolak}
            onChange={(e) => setMutasi(e.target.checked)}
            className="size-5 accent-[#059638]"
          />
          Dana sudah masuk di mutasi rekening {sistem.rekening.bank}
        </label>
        <label className="flex items-center gap-2 rounded-full bg-white px-3 text-xs text-[#667085]">
          Jam di mutasi
          <input
            type="time"
            value={jam}
            disabled={ditolak}
            onChange={(e) => setJam(e.target.value)}
            className="min-h-11 bg-transparent text-sm font-semibold text-[#101828] outline-none"
          />
        </label>
      </div>

      {catatan && (
        <p className="rounded-xl bg-[#e8f0fe] px-3 py-2.5 text-sm text-[#1849a9]">
          Catatan anggota: “{catatan}”
        </p>
      )}
      {selisih < 0 && (
        <p className="rounded-xl bg-[#fdecec] px-3 py-2.5 text-sm text-[#dc2626]">
          Nominal kurang {formatRupiah(-selisih)}. Minta anggota mentransfer kekurangannya;
          pembayaran sebagian tidak diterima.
        </p>
      )}
      {selisih > 0 && (
        <p className="rounded-xl bg-[#fdecec] px-3 py-2.5 text-sm text-[#dc2626]">
          Nominal lebih {formatRupiah(selisih)} dari tagihan. Tolak atau minta bukti ulang.
        </p>
      )}
      {!ditolak && !pengirimSama && (
        <p className="rounded-xl bg-[#fff4e5] px-3 py-2.5 text-sm text-[#b54708]">
          Nama pengirim berbeda dengan nama anggota. Pastikan anggota memang membayar lewat rekening
          ini.
        </p>
      )}
      {!ditolak && (
        <p className="rounded-xl bg-[#f0fbe6] px-3 py-2.5 text-xs text-[#0b5d2a]">
          Saat disimpan, sistem menolak bukti yang sudah pernah dipakai.
        </p>
      )}
      {galat && <Alert variant="error">{galat}</Alert>}

      <div className="mt-auto flex flex-wrap items-center gap-3 pt-2">
        {ditolak ? (
          <>
            <button type="button" onClick={onTolak} className={cn(pill, warna.danger)}>
              Tolak
            </button>
            <button type="button" onClick={onMintaUlang} className={cn(pill, warna.soft)}>
              Minta bukti ulang
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={onTolak}
            className="inline-flex min-h-11 items-center px-4 text-sm font-semibold text-[#0b5d2a]"
          >
            Tolak
          </button>
        )}
        <button
          type="button"
          disabled={!siap || proses}
          onClick={() => onTerima(jam)}
          className={cn(pill, warna.lime, 'min-w-40 flex-1')}
        >
          {proses && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {labelTerima}
        </button>
      </div>
    </div>
  );
}
