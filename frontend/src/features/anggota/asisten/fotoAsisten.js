/**
 * Olah foto lampiran Asisten (dari pemilih berkas maupun tempel/paste).
 * Modul: anggota · Penanggung jawab: Hafizh
 * Hanya JPG/PNG. Foto selalu digambar ulang jadi JPG ≤ 1600 px (≤ 2 MB, batas server), sekaligus
 * membuang metadata EXIF seperti lokasi GPS, jadi foto kamera di atas 2 MB tetap bisa dikirim.
 */

import { kecilkanFoto as kecilkan } from '@/lib/foto';

const JENIS = ['image/jpeg', 'image/png'];

/**
 * @param {File} berkas
 * @returns {Promise<Blob>} JPG ≤ 2 MB
 */
async function kecilkanFoto(berkas) {
  if (!JENIS.includes(berkas.type))
    throw new Error('Hanya foto JPG atau PNG yang bisa dilampirkan.');
  return kecilkan(berkas);
}

/**
 * Ambil foto sampai `sisa` (batas per kirim), kecilkan, lalu serahkan ke `onPilih`.
 * @param {File[]} berkas
 * @param {{ sisa: number, maks: number, onPilih: (foto: Blob[]) => void,
 *   onGalat: (pesan: string) => void }} opsi
 */
export async function siapkanFoto(berkas, { sisa, maks, onPilih, onGalat }) {
  if (!berkas.length) return;
  if (berkas.length > sisa)
    onGalat(`Maksimal ${maks} foto sekali kirim.${sisa < 1 ? ' Hapus salah satu foto dulu.' : ''}`);
  if (sisa < 1) return;
  try {
    onPilih(await Promise.all(berkas.slice(0, sisa).map(kecilkanFoto)));
  } catch (err) {
    onGalat(err.message);
  }
}
