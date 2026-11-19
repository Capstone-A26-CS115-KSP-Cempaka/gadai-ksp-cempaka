/**
 * Mengenali jenis berkas dari isinya (byte awal), bukan dari nama atau tipe yang dikirim browser.
 * Dipakai modul pendaftaran (foto KTP) dan nanti pengajuan (foto & dokumen barang).
 * Penanggung jawab: Hafizh.
 *
 * Alasannya: tipe berkas dari browser mudah dipalsukan, misalnya program .exe yang diganti
 * nama menjadi .jpg (kasus uji F baris 3), jadi sebelum disimpan isi berkas dicek di sini.
 */
const TANDA_TANGAN = {
  'image/jpeg': [0xff, 0xd8, 0xff],
  'image/png': [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  'application/pdf': [0x25, 0x50, 0x44, 0x46], // "%PDF"
};

/**
 * Menentukan jenis berkas dari byte awalnya.
 * @param {Buffer} isi isi berkas dari Multer (req.file.buffer)
 * @returns {'image/jpeg'|'image/png'|'application/pdf'|null} null bila bukan JPG, PNG, atau PDF
 */
export function jenisBerkas(isi) {
  const cocok = Object.entries(TANDA_TANGAN).find(([, tanda]) =>
    tanda.every((b, i) => isi[i] === b),
  );
  return cocok?.[0] ?? null;
}
