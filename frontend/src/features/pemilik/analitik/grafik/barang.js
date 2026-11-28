/**
 * Baris grafik kartu barang: SEMUA jenis barang, urutan dari API, tanpa baris "Lainnya".
 * Murni, tanpa React (diuji dengan node --test).
 * - 'aktif' (isi gudang, BQ-04): nilai = gadai_aktif.
 * - 'masuk' (gadai baru selama periode): nilai = gadai_baru.
 * @param {Array<{ jenis_barang: string, gadai_aktif?: number, gadai_baru?: number,
 *   persen: number, pinjaman: number }>} perJenis urutan dari API (terbanyak dulu)
 * @param {'aktif'|'masuk'} jenis
 */
export function barisBarang(perJenis, jenis) {
  const kolom = jenis === 'masuk' ? 'gadai_baru' : 'gadai_aktif';
  return perJenis.map((j, i) => ({
    nama: j.jenis_barang,
    nilai: j[kolom],
    persen: j.persen,
    pinjaman: j.pinjaman,
    i,
  }));
}
