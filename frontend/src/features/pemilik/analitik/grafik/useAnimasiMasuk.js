import { useCallback, useState } from 'react';

/**
 * Status animasi masuk satu grafik. `kunci` = identitas bentuk grafik (mis. jumlah batang): grafik
 * yang dibuat ulang dengan kunci baru beranimasi lagi; render ulang dengan kunci sama tidak.
 * `tandaiSelesai` stabil (dipakai sebagai onAnimationEnd Recharts, yang ada di dependensi efek
 * animasinya — fungsi baru di tiap render akan memulai ulang animasi).
 * @returns {{ selesai: boolean, tandaiSelesai: () => void }}
 */
export function useAnimasiMasuk(kunci) {
  const [selesaiUntuk, setSelesaiUntuk] = useState(null);
  const tandaiSelesai = useCallback(() => setSelesaiUntuk(kunci), [kunci]);
  return { selesai: selesaiUntuk === kunci, tandaiSelesai };
}
