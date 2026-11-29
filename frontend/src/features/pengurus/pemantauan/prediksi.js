// FR-19 · Prediksi risiko tunggakan di halaman Pemantauan: kalimat, saran tindakan, warna, urutan.
// Modul murni (tanpa React / alias @) agar bisa dites dengan `npm test`.
// Data dari GET /pemantauan: data[].prediksi = { label_risiko, probabilitas_menunggak, alasan,
// jatuh_tempo_target: 'YYYY-MM-DD', diperbarui_pada } atau null. Alasan dari model (ai-service):
// paling banyak 2 fakta perilaku bayar dipisah " · ".

export const RISIKO = {
  tinggi: {
    label: 'Tinggi',
    titik: 'bg-[#b42318]', // ditulis utuh agar terbaca Tailwind
    judul: 'Kemungkinan besar telat bayar',
    gaya: 'bg-[#fef3f2] text-[#b42318]',
    saran: (tgl) => `Ingatkan anggota sebelum ${tgl}`,
  },
  sedang: {
    label: 'Sedang',
    titik: 'bg-[#b54708]', // ditulis utuh agar terbaca Tailwind
    judul: 'Mungkin telat bayar',
    gaya: 'bg-[#fffaeb] text-[#b54708]',
    saran: (tgl) => `Pantau menjelang ${tgl}`,
  },
  rendah: {
    label: 'Rendah',
    titik: 'bg-[#067647]', // ditulis utuh agar terbaca Tailwind
    judul: 'Kemungkinan bayar tepat waktu',
    gaya: 'bg-[#ecfdf3] text-[#067647]',
    saran: null,
  },
};

export const URUTAN = {
  mendesak: 'Paling mendesak',
  peluang: 'Peluang telat tertinggi',
};

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

/** 'YYYY-MM-DD' → "29 Nov" (tanggal saja, tanpa zona waktu). */
export function tanggalPendek(iso) {
  const [, bulan, hari] = String(iso).split('-').map(Number);
  return bulan >= 1 && bulan <= 12 && hari ? `${hari} ${BULAN[bulan - 1]}` : '-';
}

/** 0,923 → "92%"; di bawah 0,5% → "<1%". */
export function persen(p) {
  const n = Math.round(Number(p) * 100);
  return n < 1 ? '<1%' : `${n}%`;
}

/**
 * Isi blok prediksi satu gadai, atau null bila belum ada prediksi.
 * @returns {{ label, gaya, judul, persen, tanggal, alasan: string[], saran: string|null } | null}
 */
export function ringkasPrediksi(prediksi) {
  const r = prediksi && RISIKO[prediksi.label_risiko];
  if (!r) return null;
  const tanggal = tanggalPendek(prediksi.jatuh_tempo_target);
  return {
    label: r.label,
    gaya: r.gaya,
    judul: r.judul,
    persen: persen(prediksi.probabilitas_menunggak),
    tanggal,
    alasan: String(prediksi.alasan ?? '')
      .split(' · ')
      .map((a) => a.trim())
      .filter(Boolean),
    saran: r.saran ? r.saran(tanggal) : null,
  };
}

/** Chip filter risiko: [nilai, label, jumlah]; "Belum ada" hanya muncul bila ada. */
export function chipRisiko(ringkasan) {
  const r = ringkasan?.risiko;
  const chip = [
    ['', 'Semua', ringkasan?.total_aktif],
    ...Object.entries(RISIKO).map(([k, v]) => [k, v.label, r?.[k]]),
  ];
  if (r?.belum_ada) chip.push(['belum_ada', 'Belum ada', r.belum_ada]);
  return chip;
}

/**
 * 'peluang' → peluang telat tertinggi dulu (tanpa prediksi di akhir); selain itu urutan server
 * (paling mendesak). Tidak mengubah array asli.
 */
export function urutkan(data, urutan) {
  if (urutan !== 'peluang') return data;
  const p = (t) => (t.prediksi ? Number(t.prediksi.probabilitas_menunggak) : -1);
  return [...data].sort((a, b) => p(b) - p(a));
}
