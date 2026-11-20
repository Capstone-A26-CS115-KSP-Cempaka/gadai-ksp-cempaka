import { useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';

/**
 * Mengisi judul & subjudul di topbar AnggotaLayout (Figma: judul satu baris dengan chip pengguna).
 * Penanggung jawab: Hafizh.
 * @param {string} judul
 * @param {string} [sub]
 */
export function useJudul(judul, sub) {
  const setKepala = useOutletContext();
  useEffect(() => setKepala({ judul, sub }), [setKepala, judul, sub]);
}
