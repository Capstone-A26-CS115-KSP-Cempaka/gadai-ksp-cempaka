import { angka, bulanPendek, juta, nominal, persen, waktuBatas } from './format.js';

/**
 * Kalimat saran di bawah tiap grafik, dihitung dari data API.
 * Isinya mengikuti rekomendasi notebook explanatory-analysis.ipynb, jadi diubah di sini saja.
 * Modul: pemilik/analitik · Penanggung jawab kalimat: Patrich (Data Science)
 */

const singkat = (kelompok) => kelompok.replace(' juta', ' jt');

/** Baris dengan nilai terbesar (abaikan null); seri -> baris pertama. */
function terbesar(baris, nilai) {
  return baris.reduce(
    (a, b) => (nilai(b) != null && (a == null || nilai(b) > nilai(a)) ? b : a),
    null,
  );
}

export const catatan = {
  tunggakan(d) {
    const top = d.per_jenis[0];
    if (!top) return 'Belum ada gadai aktif';
    if (!top.menunggak) return 'Tidak ada gadai yang menunggak';
    return `${top.jenis_barang} paling sering menunggak (${persen(top.persen)}). Ingatkan lebih awal sebelum jatuh tempo`;
  },

  transaksiHarian(d) {
    if (!d.tersibuk) return 'Belum ada transaksi';
    const rata = (hari) => angka(d.per_hari.find((h) => h.hari === hari)?.total, 1);
    if (d.tersibuk === d.tersepi) return `Rata-rata ${rata(d.tersibuk)} transaksi per hari buka`;
    return `Tersibuk ${d.tersibuk} (${rata(d.tersibuk)}/hari), tersepi ${d.tersepi} (${rata(d.tersepi)}/hari). Tambah petugas loket di hari ${d.tersibuk}`;
  },

  pendapatanBunga(d) {
    if (!d.total) return 'Belum ada pendapatan bunga';
    // Hanya bulan berjalan (belum lengkap): ringkasan dari API null.
    if (!d.tertinggi)
      return `Bulan berjalan baru ${juta(d.total, 1)} s.d. ${waktuBatas(d.periode)}; belum ada bulan lengkap untuk dibandingkan`;
    // Satu bulan lengkap: rata-rata tidak berarti, jadi sebutkan sumber terbesarnya.
    if (d.per_bulan?.length === 1) {
      const p = d.porsi_bayar_bunga_persen;
      return p >= 50
        ? `Sebagian besar dari bayar bunga (${persen(p)})`
        : `Sebagian besar dari bunga saat tebus (${persen(100 - p)})`;
    }
    const rata = `Rata-rata ${juta(d.rata_rata, 1)}/bulan`;
    if (d.tertinggi.bulan === d.terendah.bulan) return rata;
    return `${rata}. Tertinggi ${bulanPendek(d.tertinggi.bulan)} (${juta(d.tertinggi.total, 1)}), terendah ${bulanPendek(d.terendah.bulan)} (${juta(d.terendah.total, 1)})`;
  },

  barangMasuk(d) {
    const top = d.per_jenis[0];
    if (!top) return 'Belum ada barang masuk pada periode ini';
    return `Paling banyak masuk: ${top.jenis_barang} (${angka(top.gadai_baru)} gadai, ${persen(top.persen)}). Siapkan ruang penyimpanannya`;
  },

  jenisBarang(d) {
    const top = d.per_jenis[0];
    if (!top) return 'Belum ada gadai aktif';
    return `Prioritaskan ruang gudang ${top.jenis_barang.toLowerCase()}, pinjamannya ${nominal(top.pinjaman)}`;
  },

  /** @param {'jenis'|'pinjaman'} tampilan */
  penyelesaian(d, tampilan) {
    if (!d.selesai) return 'Belum ada gadai yang selesai';
    if (!d.dilelang) return 'Tidak ada gadai yang berakhir lelang';
    if (tampilan === 'pinjaman') {
      const k = terbesar(d.per_kelompok, (x) => x.persen_dilelang);
      return `Pinjaman ${singkat(k.kelompok)} paling sering berakhir lelang (${persen(k.persen_dilelang)})`;
    }
    const top = d.per_jenis[0];
    return `${top.jenis_barang} paling sering berakhir lelang (${persen(top.persen_dilelang)}). Taksir lebih hati-hati`;
  },

  binning(d) {
    const k = terbesar(d.kelompok, (x) => x.persen_pinjaman);
    if (!k) return 'Belum ada gadai';
    return `Pinjaman ${singkat(k.kelompok)} menyerap porsi uang terbesar (${persen(k.persen_pinjaman)})`;
  },

  lamaTunggakan(d) {
    if (!d.total_menunggak) return 'Belum ada gadai yang menunggak';
    const lewat30 = d.lama_telat.slice(1).reduce((n, k) => n + k.gadai, 0);
    return `${lewat30} dari ${d.total_menunggak} gadai telat > 30 hari. Prioritaskan penagihan`;
  },

  rfm(d) {
    const pasif = d.segmen.find((s) => s.segmen === 'Pasif Bernilai Tinggi');
    if (!pasif?.anggota) return 'Belum ada anggota Pasif Bernilai Tinggi';
    return `Hubungi kembali ${pasif.anggota} anggota Pasif Bernilai Tinggi`;
  },

  wilayah(d) {
    const urut = d.kecamatan
      .filter((k) => k.persen_dilelang != null)
      .sort((x, y) => y.persen_dilelang - x.persen_dilelang);
    if (!d.kecamatan.length)
      return `Belum ada kecamatan dengan minimal ${d.minimal_anggota} anggota`;
    if (!urut.length || !urut[0].persen_dilelang) return 'Belum ada gadai yang berakhir lelang';
    // Lebih dari dua di atas rata-rata: sebut dua tertinggi, sisanya cukup jumlahnya.
    const rata = d.rata_dilelang_persen;
    const diAtas = rata == null ? 0 : urut.filter((k) => k.persen_dilelang > rata).length;
    const [a, b] = urut.map((k) => k.kecamatan);
    if (diAtas > 2)
      return `Periksa taksiran di ${a}, ${b}, dan ${diAtas - 2} kecamatan lain di atas rata-rata`;
    return `Periksa taksiran di ${b ? `${a} dan ${b}` : a} (lelang tertinggi)`;
  },
};
