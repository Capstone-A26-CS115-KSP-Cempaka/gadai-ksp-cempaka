import { useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';

/**
 * Mengisi judul & subjudul halaman (topbar di layar lebar, di atas konten pada HP).
 * Penanggung jawab: Hafizh.
 * Konteks outlet berupa fungsi setKepala (PengurusLayout) atau objek { setKepala, slotAtas } (AnggotaLayout).
 * @param {string} judul
 * @param {string} [sub]
 * @param {boolean} [subPonsel] false = sub tidak ditampilkan di HP (mis. sudah ada strip langkah)
 */
export function useJudul(judul, sub, subPonsel = true) {
  const konteks = useOutletContext();
  const setKepala = typeof konteks === 'function' ? konteks : konteks.setKepala;
  useEffect(() => setKepala({ judul, sub, subPonsel }), [setKepala, judul, sub, subPonsel]);
}

/** Wadah DOM di atas judul HP (untuk strip langkah / tombol kembali); null di luar AnggotaLayout. */
export function useSlotAtas() {
  const konteks = useOutletContext();
  return typeof konteks === 'function' ? null : (konteks?.slotAtas ?? null);
}
