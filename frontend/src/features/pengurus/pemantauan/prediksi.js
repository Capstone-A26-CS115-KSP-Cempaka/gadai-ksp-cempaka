// FR-19 · Prediksi risiko tunggakan di halaman Pemantauan: label, warna, alasan, pilihan saringan.
// Modul murni (tanpa React / alias @) agar bisa dites dengan `npm test`.
// Data dari GET /pemantauan: data[].prediksi = { label_risiko, probabilitas_menunggak, alasan,
// jatuh_tempo_target: 'YYYY-MM-DD', diperbarui_pada } atau null. Alasan dari model (ai-service):
// paling banyak 2 fakta perilaku bayar dipisah " · ", mis. "Tunggakan 3 bulan · telat 8 dari 9";
// di layar ditampilkan dengan koma.
// Label (model v2): tinggi = peluang ≥ 75%, sedang = 16% sampai < 75%, rendah = < 16%.
// Peluang (persen) sengaja tidak ditampilkan: Pengurus cukup melihat label dan alasannya.
// `kesimpulan` = kalimat tegas sebelum alasan, mis. "Kemungkinan besar akan telat bayar. Telat 8 dari 9".
// Fakta "Tunggakan N bulan" dibuang dari alasan karena sudah tampil di kolom Status pembayaran.

export const RISIKO = {
  tinggi: {
    label: 'Tinggi',
    kesimpulan: 'Kemungkinan besar akan telat bayar',
    gaya: 'bg-[#fef3f2] text-[#b42318]',
  },
  sedang: {
    label: 'Sedang',
    kesimpulan: 'Kemungkinan akan telat bayar',
    gaya: 'bg-[#fffaeb] text-[#b54708]',
  },
  rendah: {
    label: 'Rendah',
    kesimpulan: 'Kemungkinan besar akan bayar tepat waktu',
    gaya: 'bg-[#ecfdf3] text-[#067647]',
  },
};

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

const TUNGGAKAN_BULAN = /^tunggakan \d+ bulan$/i;
const awalBesar = (teks) => teks.charAt(0).toUpperCase() + teks.slice(1);

/** 'YYYY-MM-DD' → "29 Nov" (tanggal saja, tanpa zona waktu). */
export function tanggalPendek(iso) {
  const [, bulan, hari] = String(iso).split('-').map(Number);
  return bulan >= 1 && bulan <= 12 && hari ? `${hari} ${BULAN[bulan - 1]}` : '-';
}

/**
 * Isi kolom Prediksi satu gadai, atau null bila belum ada prediksi.
 * `aksi` = rekomendasi tindakan, hanya untuk risiko tinggi: "Hubungi anggota sebelum 29 Des"
 * (tanggal = jatuh tempo yang diprediksi). Di halaman Pemantauan teks ini membuka pop up kontak.
 * @returns {{ label: string, kesimpulan: string, gaya: string, alasan: string,
 *   aksi: string | null } | null}
 */
export function ringkasPrediksi(prediksi) {
  const r = prediksi && RISIKO[prediksi.label_risiko];
  if (!r) return null;
  const tanggal = tanggalPendek(prediksi.jatuh_tempo_target);
  return {
    label: r.label,
    kesimpulan: r.kesimpulan,
    gaya: r.gaya,
    alasan: awalBesar(
      String(prediksi.alasan ?? '')
        .split(' · ')
        .map((a) => a.trim())
        // "Tunggakan N bulan" sudah terlihat di kolom Status pembayaran, jadi tidak diulang.
        .filter((a) => a && !TUNGGAKAN_BULAN.test(a))
        .join(', '),
    ),
    aksi:
      prediksi.label_risiko !== 'tinggi'
        ? null
        : tanggal === '-'
          ? 'Hubungi anggota'
          : `Hubungi anggota sebelum ${tanggal}`,
  };
}

/**
 * Pilihan dropdown Prediksi: [nilai, label], tanpa jumlah. "Belum ada prediksi" hanya muncul bila
 * ada gadainya atau sedang dipilih (supaya pilihan dari URL tetap tampil benar).
 */
export function pilihanRisiko(ringkasan, terpilih = '') {
  const pilihan = [
    ['', 'Semua prediksi'],
    ...Object.entries(RISIKO).map(([k, v]) => [k, `Prediksi ${v.label.toLowerCase()}`]),
  ];
  if (ringkasan?.risiko?.belum_ada || terpilih === 'belum_ada') {
    pilihan.push(['belum_ada', 'Belum ada prediksi']);
  }
  return pilihan;
}
