/**
 * Menyamarkan nomor identitas (NIK/nomor KTP, 16 digit) di teks bebas, termasuk yang ditulis
 * dengan spasi, titik, atau strip. Deret digit yang lebih panjang ikut disamarkan.
 * Nominal, nomor gadai, dan nomor telepon lebih pendek, jadi tidak tersentuh.
 * @param {string} teks
 * @returns {string}
 */
export const samarkanNomorIdentitas = (teks) =>
  String(teks).replace(/(?<!\d)\d(?:[ .-]?\d){15,}(?!\d)/g, '[nomor disamarkan]');
