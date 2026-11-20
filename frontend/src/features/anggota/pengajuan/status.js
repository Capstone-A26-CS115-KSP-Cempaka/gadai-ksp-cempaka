import { formatTanggal, formatTanggalJam } from '@/lib/format';

/**
 * Label, warna lencana, dan progres status pengajuan (BR-11) untuk A08 & A09.
 * Modul: anggota · Penanggung jawab: Hafizh
 * Warna mengikuti design system: info biru, ungu, sukses hijau, bahaya merah, abu.
 */
export const STATUS = {
  diajukan: { label: 'Diajukan', kelas: 'bg-blue-50 text-blue-600', isi: 1 },
  diterima: { label: 'Diterima', kelas: 'bg-violet-50 text-violet-600', isi: 2 },
  selesai: { label: 'Selesai', kelas: 'bg-success/10 text-success', isi: 4 },
  ditolak: { label: 'Ditolak', kelas: 'bg-destructive/10 text-destructive', isi: 0 },
  dibatalkan: { label: 'Dibatalkan', kelas: 'bg-muted text-muted-foreground', isi: 0 },
  kedaluwarsa: { label: 'Kedaluwarsa', kelas: 'bg-muted text-muted-foreground', isi: 0 },
};

/** Tab A08: [kunci, label, status yang termasuk]. */
export const TAB = [
  ['semua', 'Semua', null],
  ['diajukan', 'Diajukan', ['diajukan']],
  ['diterima', 'Diterima', ['diterima']],
  ['selesai', 'Selesai', ['selesai']],
  ['ditolak', 'Ditolak / dibatalkan', ['ditolak', 'dibatalkan']],
  ['kedaluwarsa', 'Kedaluwarsa', ['kedaluwarsa']],
];

/**
 * Kalimat singkat di samping progres, mis. "Datang ke kantor sebelum 9 November 2026".
 * @param {object} p item dari GET /pengajuan
 * @returns {{ teks: string, kelas?: string }}
 */
export function keteranganStatus(p) {
  switch (p.status) {
    case 'diajukan':
      return { teks: `Dikirim ${formatTanggalJam(p.diajukan_pada)} · menunggu tinjauan` };
    case 'diterima':
      return {
        teks: `Datang ke kantor sebelum ${formatTanggal(p.batas_kedatangan)}`,
        kelas: 'text-warning',
      };
    case 'selesai':
      return p.transaksi
        ? { teks: `Menjadi ${p.transaksi.kode} · ${formatTanggal(p.transaksi.tanggal_gadai)}` }
        : { teks: 'Selesai' };
    case 'ditolak':
      return { teks: `Ditolak${p.alasan_tolak ? `: ${p.alasan_tolak}` : ''}` };
    case 'kedaluwarsa':
      return { teks: `Tidak datang dalam 7 hari (s.d. ${formatTanggal(p.batas_kedatangan)})` };
    default:
      return { teks: 'Dibatalkan oleh Anda' };
  }
}

/**
 * Tautan "Ajukan ulang": membuka formulir baru berisi barang yang sama.
 * @param {object} p item pengajuan
 */
export function tautanAjukanUlang(p) {
  const q = new URLSearchParams({
    jenis: p.jenis_barang_id,
    merek: p.merek_id,
    jumlah: p.jumlah,
    ...(p.model_id && { model: p.model_id }),
    ...(p.tahun_barang && { tahun: p.tahun_barang }),
  });
  return `/anggota/ajukan?${q}`;
}
