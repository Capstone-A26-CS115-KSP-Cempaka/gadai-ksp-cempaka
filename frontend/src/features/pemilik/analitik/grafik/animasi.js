/**
 * Opsi animasi Recharts untuk grafik analitik: batang/garis tumbuh dari kosong saat grafik
 * muncul (animasi masuk). Semua seri mulai bersamaan, jadi batang bertumpuk tumbuh sebagai satu
 * batang (Recharts 3 menumbuhkan tiap potongan dari garis dasar sumbu).
 * Tanpa animasi bila "kurangi gerak" aktif, atau bila animasi masuk sudah selesai — Recharts
 * memulai animasi baru di setiap render ulang (mis. pembaruan latar 60 detik) dan menyembunyikan
 * label angka selama animasi, jadi setelah masuk animasi dimatikan agar label tidak berkedip.
 * Murni, tanpa React (diuji dengan node --test). Tooltip tidak memakai ini (tetap tanpa animasi).
 * @param {boolean} kurangiGerak hasil useKurangiGerak()
 * @param {boolean} [selesai] animasi masuk grafik ini sudah selesai (useAnimasiMasuk)
 */
export function opsiAnimasi(kurangiGerak, selesai = false) {
  if (kurangiGerak || selesai) return { isAnimationActive: false };
  return {
    isAnimationActive: true,
    animationDuration: 700,
    animationEasing: 'ease-out',
    animationBegin: 0,
  };
}
