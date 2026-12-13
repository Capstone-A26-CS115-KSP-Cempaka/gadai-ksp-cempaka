/**
 * Baris grafik kartu Barang yang Sedang Tersimpan (BQ-04): SEMUA jenis barang, urutan dari API
 * (terbanyak dulu), tanpa baris "Lainnya". Murni, tanpa React (diuji dengan node --test).
 * @param {Array<{ jenis_barang: string, gadai_aktif: number, persen: number,
 *   pinjaman: number }>} perJenis
 */
export function barisBarang(perJenis) {
  return perJenis.map((j, i) => ({
    nama: j.jenis_barang,
    nilai: j.gadai_aktif,
    persen: j.persen,
    pinjaman: j.pinjaman,
    i,
  }));
}
