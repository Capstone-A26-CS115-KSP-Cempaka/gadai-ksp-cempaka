import { useEffect, useState } from 'react';
import { api } from '@/api/axios';

// Fungsi bersama halaman Anggota (Figma 11) & Profil Anggota (Figma 23). Penanggung jawab: Daniel.

/** GET /api/v1/anggota/:id/profil */
export const ambilProfil = (id) => api.get(`/anggota/${id}/profil`).then((r) => r.data.data);

/** Profil anggota `id` → { p, galat }; respons untuk id lama diabaikan. */
export function useProfil(id, versi = 0) {
  const [hasil, setHasil] = useState({ id: null, data: null, galat: '' });
  useEffect(() => {
    let usang = false;
    ambilProfil(id).then(
      (data) => !usang && setHasil({ id, data, galat: '' }),
      (e) => !usang && setHasil({ id, data: null, galat: e.message }),
    );
    return () => {
      usang = true;
    };
  }, [id, versi]);
  const kini = hasil.id === id;
  return { p: kini ? hasil.data : null, galat: kini ? hasil.galat : '' };
}

export const inisial = (nama = '') =>
  nama
    .split(/\s+/)
    .map((k) => k[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

const bulanTahun = new Intl.DateTimeFormat('id-ID', {
  month: 'short',
  year: 'numeric',
  timeZone: 'Asia/Jakarta',
});
/** "anggota sejak Mar 2024" memakai tanggal diterima (atau tanggal daftar bila kosong). */
export const sejak = (a) => bulanTahun.format(new Date(a.diverifikasi_pada ?? a.dibuat_pada));

/** Tanggal hari ini di WIB, 'YYYY-MM-DD' (dibanding dengan jatuh_tempo). */
export const hariIniWib = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format();

/** [label, warna Tag] status akun. */
export const AKUN = {
  aktif: ['Aktif', 'hijau'],
  menunggu: ['Menunggu', 'biru'],
  ditolak: ['Ditolak', 'merah'],
  nonaktif: ['Nonaktif', 'abu'],
};

/** Status gadai; gadai aktif yang lewat jatuh tempo ditandai merah. */
export function statusGadai(g, hariIni) {
  if (g.status === 'ditebus') return ['Ditebus', 'hijau'];
  if (g.status === 'dilelang') return ['Dilelang', 'merah'];
  if (g.status === 'terjual') return ['Terjual', 'gelap'];
  if (g.status === 'gadai_aktif')
    return g.jatuh_tempo < hariIni ? ['Menunggak', 'merah'] : ['Gadai aktif', 'biru'];
  return [g.status, 'abu'];
}
