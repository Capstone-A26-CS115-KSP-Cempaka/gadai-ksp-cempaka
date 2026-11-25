import { useState } from 'react';
import { Loader2, Printer } from 'lucide-react';
import { ambilDokumen } from '@/api/gadai';

/**
 * Tombol "Cetak / Unduh" surat gadai dan kuitansi (FR-17), dipakai Anggota dan Pengurus.
 * Modul: anggota · Penanggung jawab: Hafizh
 *
 * Dokumen diambil lewat sesi masuk lalu ditulis ke tab baru, jadi tidak ada URL publik.
 * Unduh = pilih "Simpan sebagai PDF" di jendela cetak.
 */

/**
 * @param {{ kode: string, jenis: 'surat-gadai'|'kuitansi-bayar'|'kuitansi-tebus', kuitansi?: string,
 *   className?: string, label?: string, children?: React.ReactNode }} props
 *   `label` = nama lengkap untuk pembaca layar bila teks tombolnya pendek
 */
export function TombolDokumen({ kode, jenis, kuitansi, className, label, children }) {
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');

  async function buka() {
    // Tab dibuka saat klik; kalau menunggu dokumen dulu, browser menganggapnya pop-up dan memblokir.
    const tab = window.open('', '_blank');
    if (!tab) return setGalat('Izinkan pop-up untuk membuka dokumen.');
    setProses(true);
    setGalat('');
    try {
      const html = await ambilDokumen(kode, jenis, kuitansi);
      tab.document.open();
      tab.document.write(html); // semua nilai sudah di-escape di back-end
      tab.document.close();
      tab.focus();
      tab.print();
    } catch (err) {
      tab.close();
      setGalat(err.message);
    } finally {
      setProses(false);
    }
  }

  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button"
        onClick={buka}
        disabled={proses}
        aria-label={label}
        className={className}
      >
        {proses ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <Printer className="size-4" aria-hidden />
        )}
        {children}
      </button>
      {galat && (
        <span role="alert" className="max-w-60 text-xs text-destructive">
          {galat}
        </span>
      )}
    </span>
  );
}
