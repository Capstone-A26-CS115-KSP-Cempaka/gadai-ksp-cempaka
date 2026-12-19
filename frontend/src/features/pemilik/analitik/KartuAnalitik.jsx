import { Fragment, useState } from 'react';
import { AlertCircle, ArrowRight, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { catatan } from './catatan.js';
import { PopUpRincian } from './PopUpRincian';
import { useKunciTampil } from './useAnalitik';

/**
 * Kartu untuk satu grafik, lengkap dengan kerangka saat memuat dan tombol coba lagi saat gagal
 * (NFR-01). Isi grafik dibuat ulang setiap data periode baru selesai dimuat (useKunciTampil),
 * supaya animasi masuk diputar lagi.
 * Kartu memakai subgrid tiga baris (judul, grafik, insight) dari grid induknya, jadi judul dan
 * insight kartu-kartu yang bersebelahan tetap sejajar walau tinggi grafik/teksnya berbeda.
 * Grid induk cukup `grid` biasa (lihat TabRingkasan dan TabSegmen).
 * Baris ketiga = panel Rekomendasi (Figma 738:1710, "panel lembut"): kalimat saran grafik
 * (catatan.js); seluruh panel tombol pembuka pop-up drill-down. Klik batang
 * di grafik kartu juga membuka pop-up, langsung dengan filter batang itu.
 * @param {{ judul: string | ((data: any|null) => string), hasil: object,
 *   children: (data: any, sorot?: { pilih: string|null, onPilih: (kunci: string) => void }) => any,
 *   keterangan?: (data: any) => string, rincian?: { bagian: string, tampilan?: string,
 *   pilihanDiPopUp?: boolean }, aksi?: (data: any) => any, pilihan?: object }} props
 *   judul fungsi = judul ikut data (mis. periode); dipanggil dengan null saat data belum ada.
 *   keterangan = periode/cakupan data di bawah judul; aksi = tombol di samping panel;
 *   pilihan = { nilai, opsi: [[kunci, label]], onUbah } untuk berganti tampilan grafik.
 *   rincian = bagian API rincian & tampilan grafik untuk pop-up; pilihanDiPopUp = pilihan tampilan
 *   ikut tampil di pop-up.
 */
export function KartuAnalitik({
  judul,
  keterangan,
  rincian,
  aksi,
  pilihan,
  hasil,
  className,
  children,
}) {
  const { data, memuat, galat, muatUlang } = hasil;
  const teksJudul = typeof judul === 'function' ? judul(data ?? null) : judul;
  const kunciTampil = useKunciTampil(hasil);
  // null = pop-up tertutup; { filter } = terbuka (filter null = semua).
  const [fokus, setFokus] = useState(null);
  // Kalimat saran lama (catatan.js); kunci 'pendapatan-bunga' → catatan.pendapatanBunga.
  const saran =
    data && rincian && catatan[rincian.bagian.replace(/-(\w)/g, (_, c) => c.toUpperCase())]?.(data);
  const sorot = rincian && { pilih: null, onPilih: (filter) => setFokus({ filter }) };

  let isi;
  if (galat) isi = <Gagal pesan={galat} memuat={memuat} onCobaLagi={muatUlang} />;
  else if (!data) isi = <div className="h-48 animate-pulse rounded-xl bg-muted" />;
  else isi = <Fragment key={kunciTampil}>{children(data, sorot)}</Fragment>;

  return (
    <section
      className={cn(
        'row-span-3 grid min-w-0 grid-rows-subgrid gap-y-3 rounded-2xl bg-white p-4',
        className,
      )}
      aria-busy={memuat}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-heading text-base font-bold">{teksJudul}</h2>
          {keterangan && data && (
            <p className="mt-1 text-xs font-medium text-muted-foreground">{keterangan(data)}</p>
          )}
        </div>
        {pilihan && <Pilihan {...pilihan} label={`Tampilan ${teksJudul}`} />}
      </div>
      <div className={cn('min-w-0', memuat && data && 'opacity-60')}>
        {isi}
        {rincian && rincian.petunjuk !== false && data && !galat && (
          <p className="mt-2 text-[11px] text-muted-foreground">
            Klik batang untuk melihat rinciannya
          </p>
        )}
      </div>
      {data && !galat && (rincian || aksi) && (
        <div className="flex flex-wrap content-start items-start gap-x-3 gap-y-2">
          {saran && <Insight isi={saran} onBuka={() => setFokus({ filter: null })} />}
          {aksi?.(data)}
        </div>
      )}
      {fokus && data && (
        <PopUpRincian
          judul={teksJudul}
          subjudul={keterangan?.(data)}
          bagian={rincian.bagian}
          d={data}
          tampilan={rincian.tampilan}
          pilihan={rincian.pilihanDiPopUp ? pilihan : undefined}
          filterAwal={fokus.filter}
          grafik={children}
          onTutup={() => setFokus(null)}
        />
      )}
    </section>
  );
}

/**
 * Tombol pilihan bersebelahan (mis. Per jenis / Per pinjaman, 3/6/12 bln). Tombol tekan
 * (aria-pressed), bukan radio: cukup Tab tanpa tombol panah. Gaya sama dengan PilBagian Pemantauan.
 */
export function Pilihan({ nilai, opsi, onUbah, label, className }) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn('flex gap-0.5 rounded-lg bg-[#E9EDEB] p-0.5', className)}
    >
      {opsi.map(([kunci, teks]) => (
        <button
          key={kunci}
          type="button"
          aria-pressed={nilai === kunci}
          onClick={() => onUbah(kunci)}
          className={cn(
            'min-h-11 rounded-lg px-3 text-xs font-semibold sm:min-h-6',
            // Teks tidak aktif #475467: kontras 6,5:1 di atas #E9EDEB (WCAG AA ≥ 4,5).
            nilai === kunci ? 'bg-[#99FF00] text-secondary' : 'text-[#475467]',
          )}
        >
          {teks}
        </button>
      ))}
    </div>
  );
}

/** Tab segmen (Figma 752:1707): tab aktif hijau gelap; `badge` opsional di samping label. */
export function PilihTab({ nilai, opsi, onUbah }) {
  return (
    <div role="tablist" className="flex w-fit gap-1 rounded-xl bg-[#E9EDEB] p-1">
      {opsi.map(([kunci, label, badge]) => (
        <button
          key={kunci}
          type="button"
          role="tab"
          aria-selected={nilai === kunci}
          onClick={() => onUbah(kunci)}
          className={cn(
            'flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm sm:min-h-9',
            nilai === kunci
              ? 'bg-secondary font-semibold text-white'
              : 'font-medium text-muted-foreground',
          )}
        >
          {label}
          {badge != null && (
            <span
              className={cn(
                // Lebar tetap: tab tidak berubah ukuran saat angka berganti.
                'w-11 rounded-full text-center text-xs font-semibold leading-5 tabular-nums',
                nilai === kunci ? 'bg-[#99FF00] text-secondary' : 'bg-white text-[#475467]',
              )}
            >
              {badge}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

/** Panel Rekomendasi (Figma 738:1710): judul, satu kalimat, tombol panah; seluruhnya tombol. */
function Insight({ isi, onBuka }) {
  return (
    <button
      type="button"
      onClick={onBuka}
      className="flex min-w-0 flex-1 basis-full items-center gap-3 rounded-xl bg-[#F5F7F6] p-3 text-left transition hover:bg-[#EEF2F0]"
    >
      <span className="min-w-0 flex-1">
        <span className="block font-heading text-[13px] font-bold text-secondary">Rekomendasi</span>
        <span className="mt-0.5 block text-xs leading-[17px] text-[#344054]">
          {/[.!?]$/.test(isi) ? isi : `${isi}.`}
        </span>
      </span>
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white">
        <ArrowRight className="size-3.5 text-secondary" aria-hidden />
      </span>
    </button>
  );
}

/** Butir legenda: kotak warna, atau garis putus-putus bila `putus` (mis. rata-rata). */
export function Legenda({ butir, className }) {
  return (
    <ul className={cn('flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground', className)}>
      {butir.map(({ label, warna, putus }) => (
        <li key={label} className="flex items-center gap-1.5">
          {putus ? (
            <span className="w-4 border-t-[1.5px] border-dashed" style={{ borderColor: warna }} />
          ) : (
            <span className="h-2 w-3 rounded-sm" style={{ backgroundColor: warna }} />
          )}
          {label}
        </li>
      ))}
    </ul>
  );
}

function Gagal({ pesan, memuat, onCobaLagi }) {
  return (
    <div className="flex h-48 flex-col items-center justify-center gap-3 rounded-xl bg-muted px-4 text-center">
      <AlertCircle className="size-6 text-destructive" aria-hidden />
      <div>
        <p className="text-sm font-semibold">Data belum dapat dimuat</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{pesan}</p>
      </div>
      <Button variant="outline" loading={memuat} onClick={onCobaLagi}>
        {!memuat && <RefreshCw className="size-4" aria-hidden />} Coba lagi
      </Button>
    </div>
  );
}
