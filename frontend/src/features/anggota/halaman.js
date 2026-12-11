/**
 * Paginasi di sisi browser untuk daftar anggota yang sudah dimuat utuh dari API.
 * Halaman di luar jangkauan (mis. setelah daftar memendek) dijepit ke halaman terakhir.
 * @template T
 * @param {T[]} daftar
 * @param {number} halaman dimulai dari 1
 * @param {number} per jumlah item per halaman
 * @returns {{ isi: T[], halaman: number, jumlah: number }}
 */
export function potongHalaman(daftar, halaman, per) {
  const jumlah = Math.max(1, Math.ceil(daftar.length / per));
  const h = Math.min(Math.max(1, halaman), jumlah);
  return { isi: daftar.slice((h - 1) * per, h * per), halaman: h, jumlah };
}
