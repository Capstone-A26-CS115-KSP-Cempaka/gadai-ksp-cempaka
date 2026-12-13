import { useSearchParams } from 'react-router-dom';
import { bacaPeriode, bulanBerjalanWib, paramsApi, ubahParams } from './pilihanPeriode.js';

/**
 * Periode dan tab halaman Analitik dari alamat halaman (lihat pilihanPeriode.js).
 * Bulan berjalan dihitung dari jam perangkat (WIB) setiap render: pembaruan 60 detik memicu
 * render, jadi saat ganti bulan (mis. 1 Des 00.00) halaman ikut pindah tanpa muat ulang.
 * /analitik/info hanya dipakai untuk batas bawah (bulan_pertama).
 * @param {{ bulan_pertama: string|null, bulan_berjalan: string }|null} info
 * @returns {{ tab, mode, dari, bulan, rentang, langsung, bulanBerjalan: string,
 *   api: { berperiode: object, snapshot: object }, ubah: (perubahan: object) => void }}
 */
export function usePeriode(info) {
  const [params, setParams] = useSearchParams();
  const bulanBerjalan = bulanBerjalanWib();
  const periode = bacaPeriode(params, { bulanBerjalan, bulanPertama: info?.bulan_pertama });

  // Tanpa useCallback: ubah hanya dipanggil dari klik/pilihan, bukan dependensi efek.
  const ubah = (perubahan) =>
    setParams((lama) => ubahParams(lama, perubahan, bulanBerjalan), { replace: true });

  return { ...periode, bulanBerjalan, api: paramsApi(periode, info?.bulan_pertama), ubah };
}
