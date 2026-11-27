/**
 * Opsi animasi Recharts untuk grafik analitik: batang/garis tumbuh dari kosong saat grafik
 * pertama kali muncul (animasi masuk). Seri kedua dst. menyusul 120 ms.
 * Tanpa animasi bila "kurangi gerak" aktif, atau bila animasi masuk sudah selesai — Recharts
 * memulai animasi baru di setiap render ulang (mis. pembaruan latar 60 detik) dan menyembunyikan
 * label angka selama animasi, jadi setelah masuk animasi dimatikan agar label tidak berkedip.
 * Murni, tanpa React (diuji dengan node --test). Tooltip tidak memakai ini (tetap tanpa animasi).
 * @param {boolean} kurangiGerak hasil useKurangiGerak()
 * @param {number} [urutan] indeks seri dalam grafik
 * @param {boolean} [selesai] animasi masuk grafik ini sudah selesai (useAnimasiMasuk)
 */
export function opsiAnimasi(kurangiGerak, urutan = 0, selesai = false) {
  if (kurangiGerak || selesai) return { isAnimationActive: false };
  return {
    isAnimationActive: true,
    animationDuration: 700,
    animationEasing: 'ease-out',
    animationBegin: urutan * 120,
  };
}
