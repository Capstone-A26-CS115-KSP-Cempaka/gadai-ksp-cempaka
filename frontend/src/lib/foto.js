/**
 * Siapkan berkas unggahan anggota (foto barang, dokumen, bukti transfer, foto asisten).
 * Batas server 2 MB per berkas. Foto kamera ponsel sering lebih dari itu, jadi foto JPG/PNG
 * digambar ulang di kanvas menjadi JPG ≤ 1600 px (sekaligus membuang EXIF seperti lokasi GPS).
 */

export const MAKS_BYTE = 2 * 1024 * 1024; // sama dengan back-end
const SISI_MAKS = 1600;
// Foto di atas ini tidak dibaca supaya ponsel tidak kehabisan memori.
const MAKS_ASLI = 25 * 1024 * 1024;
const GAMBAR = ['image/jpeg', 'image/png'];

/**
 * Gambar ulang foto menjadi JPG ≤ 1600 px.
 * @param {File|Blob} berkas JPG/PNG
 * @returns {Promise<File>} JPG ≤ 2 MB
 */
export async function kecilkanFoto(berkas) {
  if (berkas.size > MAKS_ASLI) throw new Error('Foto terlalu besar. Pilih foto lain.');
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
  const nama = (berkas.name || 'foto').replace(/\.[^.]*$/, '') + '.jpg';
  return new File([hasil], nama, { type: 'image/jpeg' });
}

/**
 * Cek jenis, lalu: berkas ≤ 2 MB dipakai apa adanya; foto > 2 MB dikecilkan dulu;
 * PDF > 2 MB ditolak (PDF tidak bisa dikecilkan di peramban).
 * @param {File} berkas
 * @param {string[]} tipe jenis yang diizinkan, mis. ['image/jpeg','image/png','application/pdf']
 * @returns {Promise<File>}
 * @throws {Error} pesan siap tampil
 */
export async function siapkanBerkas(berkas, tipe) {
  if (!tipe.includes(berkas.type)) {
    throw new Error(
      tipe.includes('application/pdf')
        ? 'Berkas harus JPG, PNG, atau PDF.'
        : 'Foto harus JPG atau PNG.',
    );
  }
  if (berkas.size <= MAKS_BYTE) return berkas;
  if (!GAMBAR.includes(berkas.type)) throw new Error('Ukuran berkas maksimal 2 MB.');
  return kecilkanFoto(berkas);
}
