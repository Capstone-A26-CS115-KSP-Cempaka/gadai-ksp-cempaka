/**
 * Nomor dokumen berurutan per bulan: DF-YYMM-NNNN (pendaftaran), PG-YYMM-NNNN (pengajuan), dst.
 * Penanggung jawab: Hafizh.
 */

/**
 * Awalan kode untuk bulan berjalan menurut WIB (UTC+7, tanpa musim panas).
 * @param {string} jenis mis. 'DF' atau 'PG'
 * @param {Date} [sekarang]
 * @returns {string} mis. 'DF-2611-'
 */
export function awalanKode(jenis, sekarang = new Date()) {
  const wib = new Date(sekarang.getTime() + 7 * 60 * 60 * 1000);
  const yy = String(wib.getUTCFullYear() % 100).padStart(2, '0');
  const mm = String(wib.getUTCMonth() + 1).padStart(2, '0');
  return `${jenis}-${yy}${mm}-`;
}

/**
 * Kode berikutnya setelah kode terakhir bulan ini; nomor urut mulai 0001 tiap bulan.
 * @param {string} awalan hasil awalanKode
 * @param {string|null} kodeTerakhir kode terbesar berawalan sama, atau null
 * @returns {string} mis. 'DF-2611-0008'
 */
export function kodeBerikutnya(awalan, kodeTerakhir) {
  const urut = kodeTerakhir ? Number(kodeTerakhir.slice(awalan.length)) + 1 : 1;
  return `${awalan}${String(urut).padStart(4, '0')}`;
}
