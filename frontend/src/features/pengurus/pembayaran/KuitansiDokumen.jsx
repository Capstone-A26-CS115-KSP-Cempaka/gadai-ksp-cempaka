import { forwardRef } from 'react';
import logo from '@/assets/logo-ksp-cempaka.png';
import { formatRupiah, formatTanggalJam } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Dokumen kuitansi pembayaran bunga (Figma "22 Kuitansi" → Dokumen). Penanggung jawab: Daniel.
 * @param {{
 *   t: { kode: string, nama_barang: string, anggota: { nama: string, kode_anggota: string|null } },
 *   k: { kuitansi: string, tanggal_bayar: string, bulan_dari: number, bulan_sampai: number,
 *        nominal: number, metode: string, status: string, alasan_batal?: string|null, dicatat_oleh: string },
 * }} props
 */
export const KuitansiDokumen = forwardRef(function KuitansiDokumen({ t, k }, ref) {
  const batal = k.status === 'batal';
  const bulan =
    k.bulan_dari === k.bulan_sampai ? `${k.bulan_dari}` : `${k.bulan_dari}–${k.bulan_sampai}`;
  const baris = (label, nilai, tebal = false) => (
    <div className="flex items-start gap-2">
      <dt className="flex-1 font-medium text-[#667085]">{label}</dt>
      <dd className={cn('text-right text-[#101828]', tebal ? 'font-semibold' : 'font-medium')}>
        {nilai}
      </dd>
    </div>
  );

  return (
    <article
      ref={ref}
      aria-label={`Kuitansi ${k.kuitansi}`}
      className="w-full max-w-105 rounded-md bg-white px-6.5 py-5.5 text-xs leading-4 shadow-[0_8px_24px_rgba(0,0,0,0.1)]"
    >
      <p className="mb-2 text-[10px] font-bold tracking-wider text-[#b42318]">DATA CONTOH</p>
      <header className="flex items-center gap-2.5">
        <img src={logo} alt="" className="size-7 object-contain" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-[#101828]">KSP CEMPAKA CHARTA SEJAHTERA</p>
          <p className="font-medium text-[#667085]">Kuitansi Pembayaran Bunga</p>
        </div>
        <p className={cn('font-semibold', batal ? 'text-[#dc2626]' : 'text-[#059638]')}>
          {batal ? 'DIBATALKAN' : 'LUNAS'}
        </p>
      </header>
      <div className="mt-2.5 h-0.5 bg-[#059638]" />
      <dl className="mt-2.5 space-y-2.5">
        {baris('No. kuitansi', k.kuitansi, true)}
        {baris('Tanggal', formatTanggalJam(k.tanggal_bayar))}
        {baris('Transaksi', t.kode)}
        {baris('Anggota', `${t.anggota.nama} · ${t.anggota.kode_anggota ?? '-'}`)}
        {baris('Barang', t.nama_barang)}
        <div className="h-px bg-[#e4e7ec]" />
        {baris(`Bunga bulan ${bulan}`, formatRupiah(k.nominal))}
        {baris('Total dibayar', formatRupiah(k.nominal), true)}
        {baris('Metode', k.metode === 'tunai' ? 'Tunai' : 'Transfer')}
        {baris('Petugas', k.dicatat_oleh)}
        {batal && baris('Alasan batal', k.alasan_batal ?? '-')}
      </dl>
    </article>
  );
});
