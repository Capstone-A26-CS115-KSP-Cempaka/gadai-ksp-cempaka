/**
 * Olah foto lampiran Asisten (dari pemilih berkas maupun tempel/paste).
 * Modul: anggota · Penanggung jawab: Hafizh
 * Hanya JPG/PNG ≤ 2 MB yang diterima (sama dengan batas server). Foto lalu digambar ulang di kanvas
 * jadi JPG ≤ 1600 px, sekaligus membuang metadata EXIF seperti lokasi GPS.
 */

const SISI_MAKS = 1600;
const MAKS_BYTE = 2 * 1024 * 1024;
const JENIS = ['image/jpeg', 'image/png'];

/**
 * @param {File} berkas
 * @returns {Promise<Blob>} JPG ≤ 2 MB
 */
async function kecilkanFoto(berkas) {
  if (!JENIS.includes(berkas.type))
    throw new Error('Hanya foto JPG atau PNG yang bisa dilampirkan.');
  if (berkas.size > MAKS_BYTE)
    throw new Error('Ukuran foto maksimal 2 MB. Pilih foto yang lebih kecil.');
  let gambar;
  try {
    gambar = await createImageBitmap(berkas);
  } catch {
    throw new Error('Foto tidak bisa dibaca. Pakai foto JPG atau PNG.');
  }
  const skala = Math.min(1, SISI_MAKS / Math.max(gambar.width, gambar.height));
  const kanvas = document.createElement('canvas');
  kanvas.width = Math.round(gambar.width * skala);
  kanvas.height = Math.round(gambar.height * skala);
  const ctx = kanvas.getContext('2d');
  ctx.fillStyle = '#fff'; // PNG transparan tidak jadi hitam
  ctx.fillRect(0, 0, kanvas.width, kanvas.height);
  ctx.drawImage(gambar, 0, 0, kanvas.width, kanvas.height);
  gambar.close();
  const hasil = await new Promise((r) => kanvas.toBlob(r, 'image/jpeg', 0.85));
  if (!hasil || hasil.size > MAKS_BYTE) throw new Error('Ukuran foto maksimal 2 MB.');
  return hasil;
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
