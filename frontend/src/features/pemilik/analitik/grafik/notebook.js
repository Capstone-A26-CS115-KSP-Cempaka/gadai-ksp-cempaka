import { angka, bulanPendek, juta, persen, skalaSumbu, tanggalPendek } from '../format.js';

/**
 * Judul, keterangan, dan aturan sorotan grafik analitik yang meniru gambar di
 * dashboard/notebooks/explanatory-analysis.ipynb. Murni, tanpa React (diuji dengan node --test).
 * Modul: pemilik/analitik · Penanggung jawab: Patrich
 */

const BULAN_PANJANG = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const bulanSaja = (kunci) => BULAN_PANJANG[Number(kunci.slice(5, 7)) - 1];

/**
 * Bulan puncak tunggakan (latar merah di grafik per akhir bulan): bulan tertinggi, ditambah
 * tetangganya yang lebih tinggi bila tetangga itu di atas rata-rata. Notebook: Juli–Agustus.
 * @param {Array<{ bulan: string, persen: number|null }>} perBulan
 * @returns {string[]} kunci bulan, urut waktu; kosong bila < 2 bulan atau semua sama
 */
export function bulanPuncak(perBulan) {
  const nilai = perBulan.map((b) => b.persen ?? 0);
  if (nilai.length < 2 || Math.max(...nilai) === Math.min(...nilai)) return [];
  const i = nilai.indexOf(Math.max(...nilai));
  const rata = nilai.reduce((a, b) => a + b, 0) / nilai.length;
  const tetangga = [i - 1, i + 1].filter((j) => j >= 0 && j < nilai.length);
  const j = tetangga.reduce((a, b) => (nilai[b] > nilai[a] ? b : a), tetangga[0]);
  const pilih = nilai[j] > rata ? [i, j].sort((a, b) => a - b) : [i];
  return pilih.map((k) => perBulan[k].bulan);
}

/** ['2026-07', '2026-08'] -> "Puncak Juli–Agustus" */
export const teksPuncak = (bulan) => `Puncak ${bulan.map(bulanSaja).join('–')}`;

/** Label sumbu bulan: tahun ditulis di bawah bulan pertama dan setiap Januari (seperti notebook). */
export const labelSumbuBulan = (kunci, i) => ({
  bulan: bulanPendek(kunci),
  tahun: i === 0 || kunci.endsWith('-01') ? kunci.slice(0, 4) : null,
});

/**
 * Warna batang tunggakan per jenis (urut tertinggi dulu): tiga teratas merah bila di atas
 * rata-rata, yang terendah hijau bila di bawah rata-rata, sisanya netral.
 * @returns {'merah'|'hijau'|'netral'}
 */
export function warnaTunggakan(i, nilai, jumlah, rata) {
  if (rata == null || nilai == null) return 'netral';
  if (i < 3 && nilai > rata) return 'merah';
  if (i === jumlah - 1 && nilai < rata) return 'hijau';
  return 'netral';
}

/**
 * Skala sumbu dari 0 (langkah 1, 2, 5 × 10ⁿ) yang menyisakan ruang untuk label di atas/ujung
 * batang: bila sisa di atas nilai terbesar kurang dari `ruang` (bagian dari tinggi sumbu), sumbu
 * ditambah satu langkah. Mis. transaksi per hari 34,2 → 0–40, seperti notebook.
 * @returns {{ bawah: number, atas: number, ticks: number[] }}
 */
export function skalaLabel(maks, langkah = 4, ruang = 0.12) {
  const s = skalaSumbu(0, Math.max(maks, 0), langkah);
  if (maks > 0 && (s.atas - maks) / s.atas < ruang) {
    const step = s.ticks[1] - s.ticks[0];
    const atas = Number((s.atas + step).toPrecision(12));
    return { ...s, atas, ticks: [...s.ticks, atas] };
  }
  return s;
}

/**
 * Keterangan di bawah judul kartu: satu frasa pendek tentang cakupan data. Angka rinci sudah
 * tampil di grafik dan tooltip, jadi tidak diulang di sini.
 */
export const keterangan = {
  tunggakan(d) {
    if (d.per_bulan.length <= 1)
      return `Per ${tanggalPendek(d.periode.batas)}: ${persen(d.rata_rata_persen)}`;
    return `Rata-rata ${d.per_bulan.length} akhir bulan: ${persen(d.rata_rata_persen)}`;
  },

  transaksiHarian(d) {
    if (!d.tersibuk) return 'Belum ada transaksi';
    if (d.tersibuk === d.tersepi) return 'Rata-rata per hari loket buka';
    return `${d.tersibuk} paling ramai, ${d.tersepi} paling sepi`;
  },

  pendapatanBunga(d) {
    if (!d.tertinggi) return `Bulan berjalan, data sampai ${tanggalPendek(d.periode.batas)}`;
    const belum = d.periode.sementara ? ` · *${bulanPendek(d.periode.sampai)} belum lengkap` : '';
    return `Rata-rata ${juta(d.rata_rata, 1)} per bulan${belum}`;
  },

  jenisBarang(d) {
    if (!d.total_gadai_aktif) return 'Belum ada gadai aktif';
    return `${angka(d.total_gadai_aktif)} gadai aktif per ${tanggalPendek(d.periode.batas)}`;
  },

  penyelesaian(d) {
    if (!d.selesai) return 'Belum ada gadai yang selesai';
    return `${angka(d.selesai)} gadai selesai, ${persen(d.persen_dilelang)} dilelang`;
  },

  rfm(d) {
    if (!d.anggota) return 'Belum ada anggota';
    return `${angka(d.anggota)} anggota yang pernah gadai`;
  },

  binning(d) {
    return `Semua gadai sampai ${tanggalPendek(d.periode.batas)}`;
  },

  wilayah(d) {
    return `Kecamatan dengan minimal ${d.minimal_anggota} anggota`;
  },
};
