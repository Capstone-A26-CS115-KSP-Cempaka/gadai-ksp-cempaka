import { useCallback, useEffect, useState } from 'react';
import { ambilAnalitik } from './api';

/** Mengambil data satu grafik dari API, lengkap dengan status memuat dan gagal. */
export function useAnalitik(bagian, periode = {}) {
  const { bulan_akhir, jumlah_bulan } = periode;
  const [percobaan, setPercobaan] = useState(0);
  const [hasil, setHasil] = useState({ kunci: null, data: null, galat: '' });

  // Hasil disimpan bersama kuncinya agar data periode lama tidak tampil saat periode berganti.
  const kunci = [bagian, bulan_akhir, jumlah_bulan, percobaan].join('|');

  useEffect(() => {
    let aktif = true;
    ambilAnalitik(bagian, { bulan_akhir, jumlah_bulan })
      .then((data) => aktif && setHasil({ kunci, data, galat: '' }))
      .catch((err) => aktif && setHasil({ kunci, data: null, galat: err.message }));
    return () => {
      aktif = false;
    };
  }, [kunci, bagian, bulan_akhir, jumlah_bulan]);

  const muatUlang = useCallback(() => setPercobaan((n) => n + 1), []);
  return { data: hasil.data, galat: hasil.galat, memuat: hasil.kunci !== kunci, muatUlang };
}
