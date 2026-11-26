import { Bell, CircleAlert, CircleCheck, Clock, Inbox, ReceiptText } from 'lucide-react';

/**
 * Ikon & warna per jenis notifikasi, dipakai A05 Notifikasi dan Beranda (FR-38).
 * Modul: anggota · Penanggung jawab: Hafizh
 * @param {{ jenis: string }} n
 * @returns {[any, string]} komponen ikon lucide dan kelas warnanya
 */
export function gaya({ jenis }) {
  if (jenis.endsWith('_ditolak')) return [CircleAlert, 'text-destructive'];
  if (jenis === 'pengajuan_kedaluwarsa') return [CircleAlert, 'text-muted-foreground'];
  if (jenis === 'jatuh_tempo') return [Clock, 'text-warning'];
  if (jenis === 'pengajuan_diterima') return [Inbox, 'text-violet-600'];
  if (['pembayaran_tercatat', 'bukti_transfer'].includes(jenis))
    return [ReceiptText, 'text-blue-600'];
  if (['gadai_aktif', 'gadai_ditebus', 'pendaftaran_diterima'].includes(jenis))
    return [CircleCheck, 'text-success'];
  return [Bell, 'text-muted-foreground'];
}
