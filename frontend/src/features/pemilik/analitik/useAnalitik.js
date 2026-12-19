import { useCallback, useEffect, useState } from 'react';
import { ambilAnalitik, ambilAnggotaRfm, ambilInfo, ambilRincian } from './api';
import { buatSimpanan } from './simpanan.js';
import { ambilKetentuan } from '@/api/katalog';

// Hasil yang sudah dimuat disimpan selama halaman Analitik terbuka (lihat simpanan.js), supaya
// pindah tab atau kembali ke periode sebelumnya tidak meminta data ulang. Dikosongkan saat halaman
// ditutup (kosongkanSimpanan) agar data segar setiap halaman dibuka.
const simpanan = buatSimpanan();

export const kosongkanSimpanan = () => simpanan.kosongkan();

/**
 * Memuat data dengan status memuat dan gagal. `ambil` harus stabil (useCallback) dan berubah
 * bersama `kunci`.
 * - Ganti kunci (periode/bagian lain): data lama diredupkan sampai data baru datang; galat tampil.
 * - Ganti versi saja (pembaruan latar): data lama tetap tampil tanpa redup; bila gagal, data lama
 *   dipertahankan.
 */
function useMuat(kunci, ambil, versi = 0, aktifkan = true) {
  const [percobaan, setPercobaan] = useState(0);
  const [hasil, setHasil] = useState({ kunci: null, data: null, galat: '' });
  const kunciPenuh = `${kunci}#${percobaan}`;
  const isi = simpanan.ambil(kunci, versi);

  useEffect(() => {
    if (!aktifkan || simpanan.ambil(kunci, versi)) return undefined;
    let aktif = true;
    const gen = simpanan.generasi();
    ambil()
      .then((data) => {
        simpanan.simpan(kunci, versi, data, gen);
        if (aktif) setHasil({ kunci: kunciPenuh, data, galat: '' });
      })
      .catch((err) => {
        if (!aktif) return;
        setHasil((lama) =>
          lama.kunci === kunciPenuh && lama.data
            ? lama // pembaruan latar gagal: data lama tetap tampil
            : { kunci: kunciPenuh, data: null, galat: err.message },
        );
      });
    return () => {
      aktif = false;
    };
  }, [kunci, kunciPenuh, versi, ambil, aktifkan]);

  const muatUlang = useCallback(() => {
    simpanan.hapus(kunci);
    setPercobaan((n) => n + 1);
  }, [kunci]);

  // `kunci` ikut dikembalikan: bila memuat false, data yang tampil adalah data kunci ini
  // (dipakai useKunciTampil untuk memutar ulang animasi grafik saat periode berganti).
  if (!aktifkan) return { data: null, galat: '', memuat: false, muatUlang, kunci };
  if (isi) return { data: isi.data, galat: '', memuat: false, muatUlang, kunci };
  // Hanya versi yang naik: tampilkan data lama (simpanan versi lama atau hasil terakhir) tanpa
  // status memuat sambil data baru diambil di latar.
  const lama = simpanan.terakhir(kunci);
  if (lama) return { data: lama.data, galat: '', memuat: false, muatUlang, kunci };
  if (hasil.kunci === kunciPenuh && hasil.data)
    return { data: hasil.data, galat: '', memuat: false, muatUlang, kunci };
  const memuat = hasil.kunci !== kunciPenuh;
  return { data: hasil.data, galat: hasil.galat, memuat, muatUlang, kunci };
}

/**
 * Kunci data yang sedang tampil di grafik. Pindah ke kunci baru hanya setelah data kunci itu
 * selesai dimuat; selama memuat, data lama yang diredupkan tetap memakai kunci lama. Dipakai
 * sebagai `key` isi grafik, jadi grafik dibuat ulang (dan beranimasi lagi) saat periode berganti,
 * tetapi tidak saat pembaruan latar 60 detik (kunci sama).
 * @param {{ data: any, memuat: boolean, kunci?: string }} hasil hasil useAnalitik
 */
export function useKunciTampil({ data, memuat, kunci }) {
  const [tampil, setTampil] = useState(kunci);
  if (data && !memuat && kunci !== tampil) setTampil(kunci);
  return data && !memuat ? kunci : tampil;
}

/** Data satu grafik dari API. `aktifkan` false = tidak diambil (data null). */
export function useAnalitik(bagian, periode = {}, versi = 0, aktifkan = true) {
  const { bulan_akhir, jumlah_bulan } = periode;
  const ambil = useCallback(
    () => ambilAnalitik(bagian, { bulan_akhir, jumlah_bulan }),
    [bagian, bulan_akhir, jumlah_bulan],
  );
  return useMuat(`${bagian}|${bulan_akhir ?? ''}|${jumlah_bulan ?? ''}`, ambil, versi, aktifkan);
}

/** Info pilihan periode (bulan pertama data). Gagal → `muatUlang` untuk mencoba lagi. */
export function useInfoAnalitik() {
  return useMuat('info', ambilInfo);
}

/** Ketentuan umum KSP (tarif bunga per bulan dan masa gadai). */
export function useKetentuan() {
  return useMuat('ketentuan', ambilKetentuan);
}

/** Daftar anggota satu segmen RFM. */
export function useAnggotaRfm(segmen, bulanAkhir, versi = 0) {
  const ambil = useCallback(() => ambilAnggotaRfm(segmen, bulanAkhir), [segmen, bulanAkhir]);
  return useMuat(`rfm-anggota|${segmen}|${bulanAkhir ?? ''}`, ambil, versi);
}

/**
 * Satu halaman rincian grafik untuk pop-up. `params` = { bulan_akhir, jumlah_bulan, tampilan,
 * filter, halaman }; halaman dipotong di backend (20 baris).
 */
export function useRincian(bagian, params) {
  const { bulan_akhir, jumlah_bulan, tampilan, filter, halaman } = params;
  const ambil = useCallback(
    () => ambilRincian(bagian, { bulan_akhir, jumlah_bulan, tampilan, filter, halaman }),
    [bagian, bulan_akhir, jumlah_bulan, tampilan, filter, halaman],
  );
  return useMuat(`rincian|${bagian}|${JSON.stringify(params)}`, ambil);
}
