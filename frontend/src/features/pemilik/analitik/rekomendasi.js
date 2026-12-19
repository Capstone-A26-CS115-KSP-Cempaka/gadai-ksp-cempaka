import { angka, namaBulan, nominal, persen, tanggalPendek } from './format.js';

/**
 * Rekomendasi tindakan per grafik untuk tab Rekomendasi di pop-up dan panel di kartu.
 * Kondisi dipilih dari data grafik (respons API yang sama dengan kartu). Kalimat pembuka berisi
 * data, pembanding, lalu artinya dengan bahasa sederhana; poin (maks. 4) berupa tindakan dengan bahasa sederhana dan tidak mengubah aturan
 * sistem (persen pinjaman, batas usia, masa gadai). Alur poin: terima barang → sebelum jatuh
 * tempo → setelah telat. Kalimat saran lama (catatan.js) tidak diubah.
 * Modul: pemilik/analitik · Penanggung jawab: Dennis
 *
 * @returns {{ kondisi: string, pembuka: string, poin: Array<{ judul: string, isi: string }>,
 *   ringkas: string } | null} null = grafik belum punya aturan rekomendasi
 */

/** Satu jenis dianggap menonjol bila ≥ 1,5 × rata-rata dan gadainya cukup banyak. */
export const KALI_MENONJOL = 1.5;
export const MINIMAL_GADAI = 20;

/** Cara memeriksa barang per jenis; jenis baru memakai kalimat umum. */
export const CEK_KONDISI = {
  'Kipas Angin / AC': 'Nyalakan dulu unitnya. Kalau ada karat, freon bocor, atau remote hilang',
  Laptop: 'Nyalakan dan cek baterai. Kalau layar bergaris, engsel patah, atau tombol rusak',
  Smartphone: 'Cek layar dan baterai. Kalau layar retak, akun terkunci, atau baterai cepat habis',
  Motor: 'Hidupkan mesin dan cocokkan dengan STNK/BPKB. Kalau mesin kasar atau surat tidak sesuai',
  'Kompor Gas':
    'Nyalakan semua tungkunya. Kalau api tidak rata, selang bocor, atau badannya berkarat',
  Kulkas: 'Nyalakan sampai dingin. Kalau tidak dingin, ada karat, atau karet pintunya rusak',
  'Perhiasan Emas':
    'Uji kadar dan timbang ulang. Kalau kadar tidak sesuai surat atau beratnya kurang',
  'Rice Cooker': 'Nyalakan dan cek pemanasnya. Kalau tidak panas, panci penyok, atau kabel rusak',
  Sepeda: 'Cek rangka, rem, dan rantai. Kalau rangka retak, rem tidak pakem, atau rantai aus',
  TV: 'Nyalakan dan cek layarnya. Kalau ada garis, bintik mati, atau remotenya hilang',
};
export const CEK_UMUM = 'Periksa kondisi barang. Kalau ada kerusakan';

/** ['a', 'b', 'c'] → "a, b, atau c" */
const daftar = (arr, kata = 'atau') =>
  arr.length < 2 ? (arr[0] ?? '') : `${arr.slice(0, -1).join(', ')}, ${kata} ${arr.at(-1)}`;

/** 2,04 → "2"; 1,6 → "1,5" (dibulatkan ke 0,5). */
const kali = (x) => angka(Math.round(x * 2) / 2, Number.isInteger(Math.round(x * 2) / 2) ? 0 : 1);

/** 'Kipas Angin / AC' → 'kipas angin / AC'; singkatan seperti 'TV' tetap. */
const kecil = (n) =>
  n
    .split(' ')
    .map((w) => (w === w.toUpperCase() ? w : w.toLowerCase()))
    .join(' ');

/** Selisih ≤ 1 poin atau ≤ 10% dianggap sama dengan rata-rata (hindari "14% di atas 14%"). */
const dekat = (x, rata) => Math.abs(x - rata) <= Math.max(1, rata * 0.1);
/** 'atas' | 'bawah' | 'sama' terhadap rata-rata. */
const posisi = (x, rata) => (dekat(x, rata) ? 'sama' : x > rata ? 'atas' : 'bawah');
const KATA_POSISI = { atas: 'di atas', bawah: 'di bawah', sama: 'hampir sama dengan' };

const ringkas = (pembuka, poin) => poin[0]?.judul ?? pembuka;
const hasil = (kondisi, pembuka, poin) => ({
  kondisi,
  pembuka,
  poin,
  ringkas: ringkas(pembuka, poin),
});

// ---------- Tunggakan Gadai Aktif ----------

const POIN = {
  teliti: (jenis) => ({
    judul: `Lebih teliti saat menerima ${jenis}`,
    isi: `${CEK_KONDISI[jenis] ?? CEK_UMUM}, masukkan ke grade C dan tawarkan pinjaman dari angka terendah.`,
  }),
  ingatkanAwal: {
    judul: 'Ingatkan pemiliknya lebih awal',
    isi: 'Saat gadai jenis ini mendekati jatuh tempo, hubungi pemiliknya lebih dulu dibanding pemilik barang lain.',
  },
  barangLain: (aman) => ({
    judul: 'Arahkan nasabah yang pernah telat ke barang lain',
    isi: `Kalau nasabah pernah telat lebih dari sebulan, sarankan memakai ${daftar(aman)} sebagai jaminan.`,
  }),
  ingatkanSemua: {
    judul: 'Ingatkan semua nasabah sebelum jatuh tempo',
    isi: 'Hubungi nasabah sekitar seminggu sebelum jatuh tempo, jangan menunggu sampai mereka telat.',
  },
  tagih: {
    judul: 'Tagih segera begitu nasabah telat',
    isi: 'Utamakan nasabah yang baru telat. Makin lama telatnya, makin kecil kemungkinan barangnya ditebus.',
  },
  lanjutkan: {
    judul: 'Lanjutkan cara yang sekarang',
    isi: 'Pengingat dan penagihan yang berjalan sudah membantu. Tetap pantau setiap bulan agar tidak naik lagi.',
  },
};

/** "Dalam 6 bulan terakhir" / "Pada Okt 2026" (periode satu bulan). */
const dalam = (d) =>
  d.per_bulan.length > 1
    ? `Dalam ${d.per_bulan.length} bulan terakhir`
    : `Pada ${namaBulan(d.per_bulan[0].bulan)}`;

function tunggakan(d, { tampilan, filter } = {}) {
  const rata = d.rata_rata_persen;
  const bulan = d.per_bulan.filter((b) => b.persen != null);
  if (!rata) return hasil('E', 'Belum ada gadai yang telat bayar.', []);

  // 3 jenis dengan tunggakan terendah sebagai jaminan alternatif (tanpa jenis yang dibahas).
  const aman = (jenis) =>
    [...d.per_jenis]
      .filter((j) => j.jenis_barang !== jenis && j.persen != null)
      .sort((a, b) => a.persen - b.persen)
      .slice(0, 3)
      .map((j) => kecil(j.jenis_barang));
  const poinA = (jenis) => [
    POIN.teliti(jenis),
    POIN.ingatkanAwal,
    ...(aman(jenis).length ? [POIN.barangLain(aman(jenis))] : []),
  ];
  const p = (x) => persen(x, 0);
  const rataBulan = `rata-rata ${d.per_bulan.length} bulan terakhir (${p(rata)})`;
  const dataJ = (j) =>
    `${dalam(d)}, ${angka(j.menunggak)} dari ${angka(j.gadai_aktif)} gadai ${j.jenis_barang} telat bayar (${p(j.persen)}), sedangkan rata-rata semua barang ${p(rata)}.`;
  const pembukaA = (j) =>
    `${dataJ(j)} Jadi ${j.jenis_barang} sekitar ${kali(j.persen / rata)} kali lebih sering telat dibanding barang lain.`;
  const menonjol = (j) => j && j.persen >= KALI_MENONJOL * rata && j.gadai_aktif >= MINIMAL_GADAI;
  const ARTI_JENIS = {
    atas: 'lebih sering telat dibanding barang lain',
    bawah: 'lebih jarang telat dibanding barang lain',
    sama: 'hampir sama dengan barang lain',
  };

  // Per jenis hanya membaca data jenis; per bulan hanya membaca data bulan.
  if (tampilan !== 'bulan') {
    if (filter) {
      const j = d.per_jenis.find((x) => x.jenis_barang === filter);
      if (!j?.menunggak) return hasil('E', `Belum ada gadai ${filter} yang telat bayar.`, []);
      if (menonjol(j)) return hasil('A', pembukaA(j), poinA(j.jenis_barang));
      const k = posisi(j.persen, rata);
      const pembuka = `${dataJ(j)} Jadi ${j.jenis_barang} ${ARTI_JENIS[k]}.`;
      return k === 'atas'
        ? hasil('B', pembuka, [POIN.ingatkanSemua, POIN.tagih])
        : hasil('D', pembuka, [POIN.lanjutkan]);
    }
    const j = [...d.per_jenis].sort((a, b) => b.persen - a.persen).find(menonjol);
    if (j) return hasil('A', pembukaA(j), poinA(j.jenis_barang));
    return hasil(
      'D',
      `${dalam(d)}, rata-rata ${p(rata)} gadai aktif telat bayar. Tidak ada jenis barang yang jauh lebih sering telat.`,
      [POIN.lanjutkan],
    );
  }

  // Satu bulan saja: tidak ada bulan lain untuk dibandingkan.
  if (d.per_bulan.length < 2) {
    const b = bulan[0];
    if (!b?.menunggak) return hasil('E', 'Belum ada gadai yang telat bayar.', []);
    return hasil(
      'C',
      `Pada ${namaBulan(b.bulan)}, ${p(b.persen)} gadai aktif telat bayar. Pilih beberapa bulan untuk melihat apakah angkanya naik atau turun.`,
      [POIN.ingatkanSemua, POIN.tagih],
    );
  }

  const kalimatBulan = (b) => {
    const k = posisi(b.persen, rata);
    const arti = {
      atas: ' Jadi bulan itu lebih banyak yang telat dibanding biasanya.',
      bawah: ' Jadi bulan itu lebih sedikit yang telat dibanding biasanya.',
      sama: '',
    }[k];
    return [
      k,
      `Pada ${namaBulan(b.bulan)}, ${p(b.persen)} gadai telat bayar, ${KATA_POSISI[k]} ${rataBulan}.${arti}`,
    ];
  };

  if (filter) {
    const b = bulan.find((x) => x.bulan === filter);
    if (!b?.menunggak)
      return hasil('E', `Pada ${namaBulan(filter)} belum ada gadai yang telat bayar.`, []);
    const [k, pembuka] = kalimatBulan(b);
    return k === 'atas'
      ? hasil('B', pembuka, [POIN.ingatkanSemua, POIN.tagih])
      : hasil('D', pembuka, [POIN.lanjutkan]);
  }

  const [b3, b2, b1] = bulan.slice(-3);
  // Periode 2 bulan: slice(-3) lebih pendek, jadi b1 kosong.
  const naik =
    bulan.length >= 3 && b3.persen < b2.persen && b2.persen < b1.persen && b1.persen > rata;
  if (naik)
    return hasil(
      'B',
      `Gadai yang telat bayar naik dua bulan berturut-turut: ${p(b3.persen)} pada ${namaBulan(b3.bulan)}, ${p(b2.persen)} pada ${namaBulan(b2.bulan)}, lalu ${p(b1.persen)} pada ${namaBulan(b1.bulan)}. Angka terakhir sudah di atas ${rataBulan}.`,
      [POIN.ingatkanSemua, POIN.tagih],
    );
  const akhir = bulan.at(-1);
  const lalu = bulan.at(-2);
  const [k, pembuka] = kalimatBulan(akhir);
  if (k === 'bawah' && lalu && akhir.persen < lalu.persen)
    return hasil(
      'D',
      `Gadai yang telat turun menjadi ${p(akhir.persen)} pada ${namaBulan(akhir.bulan)}, dari ${p(lalu.persen)} pada ${namaBulan(lalu.bulan)}. Angka ini di bawah ${rataBulan}, jadi penagihan mulai membaik.`,
      [POIN.lanjutkan],
    );
  return k === 'atas'
    ? hasil('B', pembuka, [POIN.ingatkanSemua, POIN.tagih])
    : hasil('D', pembuka, [POIN.lanjutkan]);
}

// ---------- 8 grafik lain (pola sama: E = data kosong, tanpa poin) ----------

export const KALI_HARI_SIBUK = 1.3;
export const PORSI_JENIS_DOMINAN = 20;
export const PORSI_LAMA_TELAT = 30;
export const PORSI_BARU_TELAT = 50;
export const PORSI_UANG_TERPUSAT = 40;
export const PORSI_BAYAR_BUNGA = 50;

const p0 = (x) => persen(x, 0);
const rataRata = (arr) => arr.reduce((a, b) => a + b, 0) / (arr.length || 1);
const poin = (judul, isi) => ({ judul, isi });

const P = {
  hubungiAktif: (apa) =>
    poin(
      `Hubungi pemilik gadai aktif ${apa} sebelum batas lelang`,
      'Telepon pemiliknya begitu telat, jangan menunggu sampai barang bisa dilelang.',
    ),
  bayarBunga: poin(
    'Tawarkan bayar bunga agar barang tidak dilelang',
    'Nasabah yang belum siap menebus cukup membayar bunga bulan itu supaya gadainya berlanjut.',
  ),
  cekRiwayat: poin(
    'Cek riwayat nasabah sebelum memberi pinjaman besar',
    'Lihat apakah nasabah pernah telat atau barangnya pernah dilelang sebelum menyetujui pinjaman.',
  ),
};

/** "Dalam 6 bulan terakhir" / "Pada Des 2026" dari periode respons. */
const dalamPeriode = ({ dari, sampai }) =>
  dari === sampai
    ? `Pada ${namaBulan(sampai)}`
    : `Dalam ${jumlahBulan(dari, sampai)} bulan terakhir`;
const jumlahBulan = (dari, sampai) => {
  const [a, b] = [dari, sampai].map((x) => x.split('-').map(Number));
  return (b[0] - a[0]) * 12 + b[1] - a[1] + 1;
};

function transaksiHarian(d, { filter } = {}) {
  const hari = d.per_hari.filter((h) => h.total > 0);
  if (!hari.length) return hasil('E', 'Belum ada transaksi di periode ini.', []);
  const rata = rataRata(hari.map((h) => h.total));
  const sibuk = hari.find((h) => h.hari === d.tersibuk) ?? hari[0];
  const sepi = hari.find((h) => h.hari === d.tersepi) ?? hari.at(-1);
  const tambah = (h) =>
    poin(
      `Tambah petugas loket di hari ${h}`,
      'Jadwalkan petugas tambahan supaya antrean bayar bunga dan gadai baru tidak menumpuk.',
    );
  const kas = (h) =>
    poin(
      `Siapkan kas dan kuitansi lebih awal di hari ${h}`,
      'Hitung kas dan siapkan kuitansi sebelum loket buka.',
    );
  const rekap = (h) =>
    poin(
      `Pakai hari ${h} untuk rekap dan cek gudang`,
      'Saat loket sepi, rekap transaksi minggu itu dan periksa barang di gudang.',
    );
  const pertahankan = poin(
    'Pertahankan jumlah petugas',
    'Transaksi tiap hari hampir sama, jadwal petugas sekarang sudah cukup.',
  );

  // 35 → "35", 27,6 → "27,6"
  const n = (x) => angka(x, Number.isInteger(Math.round(x * 10) / 10) ? 0 : 1);
  const semua = `Rata-rata semua hari ${n(rata)} transaksi.`;

  if (filter) {
    const h = d.per_hari.find((x) => x.hari === filter);
    if (!h?.total) return hasil('E', `Belum ada transaksi di hari ${filter}.`, []);
    const k = posisi(h.total, rata);
    const awal = `Setiap hari ${h.hari} loket buka, rata-rata ada ${n(h.total)} transaksi. ${semua}`;
    if (k === 'sama')
      return hasil('C', `${awal} Jadi hari ${h.hari} hampir sama dengan hari lain.`, [pertahankan]);
    const pembuka = `${awal} Jadi hari ${h.hari} termasuk ${k === 'atas' ? 'ramai' : 'sepi'}, ${p0(Math.abs(h.total / rata - 1) * 100)} ${KATA_POSISI[k]} rata-rata.`;
    return k === 'atas'
      ? hasil('A', pembuka, [tambah(h.hari), kas(h.hari)])
      : hasil('B', pembuka, [rekap(h.hari)]);
  }
  const lebih = p0((sibuk.total / sepi.total - 1) * 100);
  const data = `Loket paling ramai di hari ${sibuk.hari}, rata-rata ${n(sibuk.total)} transaksi setiap hari ${sibuk.hari}. Paling sepi di hari ${sepi.hari}, rata-rata ${n(sepi.total)} transaksi.`;
  if (sibuk.total >= KALI_HARI_SIBUK * sepi.total)
    return hasil('A', `${data} Hari ${sibuk.hari} ${lebih} lebih ramai dari hari ${sepi.hari}.`, [
      tambah(sibuk.hari),
      kas(sibuk.hari),
      rekap(sepi.hari),
    ]);
  return hasil('B', `${data} Selisihnya hanya ${lebih}, jadi ramainya hampir sama tiap hari.`, [
    pertahankan,
    rekap(sepi.hari),
  ]);
}

function pendapatanBunga(d, { filter } = {}) {
  if (!d.total) return hasil('E', 'Belum ada pendapatan bunga di periode ini.', []);
  // Bulan berjalan belum lengkap, jadi tidak dibandingkan.
  const lengkap = d.periode.sementara ? d.per_bulan.slice(0, -1) : d.per_bulan;
  const rata = d.rata_rata;
  const n = lengkap.length;
  const ingatkan = poin(
    'Ingatkan nasabah membayar bunga sebelum jatuh tempo',
    'Hubungi nasabah sekitar seminggu sebelum jatuh tempo supaya bunga masuk tepat waktu.',
  );
  const poinTurun = [
    ingatkan,
    poin('Tagih bunga yang tertunggak', 'Mulai dari nasabah yang baru telat satu bulan.'),
    P.bayarBunga,
  ];
  const tebus = d.porsi_bayar_bunga_persen < PORSI_BAYAR_BUNGA;
  const poinTebus = poin(
    'Dorong bayar bunga tiap bulan',
    'Sampaikan ke nasabah bahwa bunga bisa dibayar tiap bulan, jangan menunggu saat menebus.',
  );
  const poinNaik = [
    poin(
      'Lanjutkan pengingat yang sekarang',
      'Pengingat yang berjalan sudah membuat bunga masuk tepat waktu.',
    ),
    poin(
      'Siapkan kas untuk bulan ramai',
      'Bulan dengan banyak bayar bunga biasanya juga ramai gadai baru.',
    ),
  ];

  const belumSelesai = (b) =>
    hasil(
      'E',
      `${namaBulan(b.bulan)} belum selesai; sampai ${tanggalPendek(d.periode.batas)} pendapatan bunganya ${nominal(b.total)}.`,
      [],
    );
  // Satu bulan lengkap saja: tidak ada bulan lain untuk dibandingkan.
  const tanpaBanding = (b) =>
    tebus
      ? hasil(
          'B',
          `Pendapatan bunga ${namaBulan(b.bulan)} ${nominal(b.total)}. Hanya ${p0(d.porsi_bayar_bunga_persen)} di antaranya dari nasabah yang membayar bunga tiap bulan; sisanya baru dibayar saat menebus.`,
          [ingatkan, poinTebus],
        )
      : hasil(
          'C',
          `Pendapatan bunga ${namaBulan(b.bulan)} ${nominal(b.total)}. Sebanyak ${p0(d.porsi_bayar_bunga_persen)} di antaranya dari nasabah yang membayar bunga tiap bulan, jadi bunga sebagian besar masuk tepat waktu.`,
          [poinNaik[0]],
        );

  if (filter) {
    const b = d.per_bulan.find((x) => x.bulan === filter);
    if (!b?.total) return hasil('E', `Belum ada pendapatan bunga pada ${namaBulan(filter)}.`, []);
    if (!lengkap.includes(b)) return belumSelesai(b);
    if (n < 2) return tanpaBanding(b);
    const k = posisi(b.total, rata);
    const arti = {
      atas: 'lebih besar dari',
      bawah: 'lebih kecil dari',
      sama: 'hampir sama dengan',
    }[k];
    const pembuka = `Pendapatan bunga ${namaBulan(b.bulan)} ${nominal(b.total)}, sedangkan rata-rata ${n} bulan ${nominal(rata)}. Jadi bulan itu ${arti} biasanya.`;
    if (k === 'bawah') return hasil('A', pembuka, poinTurun);
    return k === 'atas' ? hasil('D', pembuka, poinNaik) : hasil('C', pembuka, [poinNaik[0]]);
  }
  const [b1, b2] = [lengkap.at(-1), lengkap.at(-2)];
  if (!b1) return belumSelesai(d.per_bulan.at(-1));
  if (n < 2) return tanpaBanding(b1);
  const k = posisi(b1.total, rata);
  if (k === 'bawah') {
    const turun = b2 && b1.total < b2.total;
    return hasil(
      'A',
      turun
        ? `Pendapatan bunga ${namaBulan(b1.bulan)} ${nominal(b1.total)}, turun ${p0((1 - b1.total / b2.total) * 100)} dari ${namaBulan(b2.bulan)} (${nominal(b2.total)}). Angka ini juga di bawah rata-rata ${n} bulan (${nominal(rata)}).`
        : `Pendapatan bunga ${namaBulan(b1.bulan)} ${nominal(b1.total)}, di bawah rata-rata ${n} bulan (${nominal(rata)}). Jadi bunga yang masuk bulan itu lebih sedikit dari biasanya.`,
      tebus ? [...poinTurun, poinTebus] : poinTurun,
    );
  }
  if (tebus)
    return hasil(
      'B',
      `Hanya ${p0(d.porsi_bayar_bunga_persen)} pendapatan bunga berasal dari nasabah yang membayar bunga tiap bulan. Sisanya, ${p0(100 - d.porsi_bayar_bunga_persen)}, baru dibayar saat nasabah menebus barang, jadi uang bunga sering masuk terlambat.`,
      [ingatkan, poinTebus],
    );
  if (k === 'sama')
    return hasil(
      'C',
      `Pendapatan bunga ${namaBulan(b1.bulan)} ${nominal(b1.total)}, hampir sama dengan rata-rata ${n} bulan (${nominal(rata)}).`,
      [poinNaik[0]],
    );
  return hasil(
    'D',
    `Pendapatan bunga ${namaBulan(b1.bulan)} ${nominal(b1.total)}, di atas rata-rata ${n} bulan (${nominal(rata)}). Jadi bunga masuk dengan baik bulan itu.`,
    poinNaik,
  );
}

/** Tempat simpan per jenis; jenis lain di rak. */
const TEMPAT = {
  Motor: 'area parkir',
  Sepeda: 'area parkir',
  'Perhiasan Emas': 'brankas',
  Kulkas: 'area barang besar',
  TV: 'area barang besar',
  'Kipas Angin / AC': 'area barang besar',
};
/** Perawatan barang selama disimpan (beda dengan cek saat menerima di CEK_KONDISI). */
const CEK_SIMPAN = {
  Motor: 'Panaskan mesin sebentar, lalu cek aki dan tekanan ban',
  Sepeda: 'Cek ban dan rantai, lalu bersihkan karatnya',
  'Perhiasan Emas': 'Cocokkan jumlah dan beratnya dengan catatan gadai',
  Smartphone: 'Isi daya baterainya supaya tidak rusak karena lama mati',
  Laptop: 'Isi daya baterainya supaya tidak rusak karena lama mati',
};
const CEK_SIMPAN_UMUM = 'Cek debu, karat, dan kelengkapannya seperti kabel atau remote';

function jenisBarang(d, { filter } = {}) {
  if (!d.total_gadai_aktif) return hasil('E', 'Belum ada barang yang tersimpan.', []);
  const tempat = (j) => TEMPAT[j] ?? 'rak';
  const rak = (j) =>
    poin(
      `Siapkan ${tempat(j)} khusus untuk ${kecil(j)}`,
      'Barang yang paling banyak sebaiknya punya tempat sendiri supaya mudah dicari saat ditebus.',
    );
  const cek = (j) =>
    poin(
      `Periksa kondisi ${kecil(j)} tiap bulan`,
      `${CEK_SIMPAN[j] ?? CEK_SIMPAN_UMUM}. Kalau ada yang rusak atau tidak cocok, catat dan kabari pemiliknya.`,
    );

  if (filter) {
    const j = d.per_jenis.find((x) => x.jenis_barang === filter);
    if (!j?.gadai_aktif) return hasil('E', `Belum ada ${filter} yang tersimpan.`, []);
    const pembuka = `Saat ini ada ${angka(j.gadai_aktif)} ${j.jenis_barang} tersimpan di gudang, ${p0(j.persen)} dari ${angka(d.total_gadai_aktif)} barang, dengan total pinjaman ${nominal(j.pinjaman)}.${j.persen >= PORSI_JENIS_DOMINAN ? ` Jadi ${j.jenis_barang} termasuk barang yang paling banyak disimpan.` : ''}`;
    return j.persen >= PORSI_JENIS_DOMINAN
      ? hasil('A', pembuka, [rak(j.jenis_barang), cek(j.jenis_barang)])
      : hasil('B', pembuka, [cek(j.jenis_barang)]);
  }
  const top = d.per_jenis[0];
  if (top.persen >= PORSI_JENIS_DOMINAN)
    return hasil(
      'A',
      `Saat ini ada ${angka(top.gadai_aktif)} ${top.jenis_barang} tersimpan di gudang, ${p0(top.persen)} dari ${angka(d.total_gadai_aktif)} barang. Jadi ${top.jenis_barang} adalah barang yang paling banyak disimpan.`,
      [rak(top.jenis_barang), cek(top.jenis_barang)],
    );
  const tiga = d.per_jenis.slice(0, 3);
  return hasil(
    'B',
    `Tiga jenis terbanyak, ${daftar(
      tiga.map((j) => j.jenis_barang),
      'dan',
    )}, mengisi ${p0(tiga.reduce((a, j) => a + j.persen, 0))} dari ${angka(d.total_gadai_aktif)} barang yang tersimpan. Tidak ada satu jenis yang memenuhi gudang.`,
    [
      poin(
        'Atur tempat simpan tiga jenis terbanyak',
        `Simpan ${daftar(
          tiga.map((j) => `${kecil(j.jenis_barang)} di ${tempat(j.jenis_barang)}`),
          'dan',
        )} supaya cepat dicari saat ditebus.`,
      ),
      cek(top.jenis_barang),
    ],
  );
}

const PINJAMAN_BESAR = ['5–10 juta', '> 10 juta'];

function penyelesaian(d, { tampilan, filter } = {}) {
  const rata = d.persen_dilelang;
  if (!d.selesai || !d.dilelang) return hasil('E', 'Belum ada gadai yang dilelang.', []);
  const dalam = dalamPeriode(d.periode);
  const teliti = (j) =>
    poin(
      `Taksir ${kecil(j)} sesuai kondisi nyata`,
      `${CEK_KONDISI[j] ?? CEK_UMUM}, tawarkan pinjaman dari angka terendah.`,
    );
  const menonjol = (x) => x.selesai >= MINIMAL_GADAI && x.persen_dilelang >= KALI_MENONJOL * rata;
  const besar = (x) => PINJAMAN_BESAR.includes(x.kelompok);
  // Pinjaman besar cukup di atas rata-rata (uang yang dipertaruhkan besar); lainnya ≥ 1,5×.
  const kelompokTinggi = (x) =>
    besar(x)
      ? x.selesai >= MINIMAL_GADAI && posisi(x.persen_dilelang, rata) === 'atas'
      : menonjol(x);
  const urut = (arr) => [...arr].sort((a, b) => b.persen_dilelang - a.persen_dilelang);
  const jumlah = (x, nama) =>
    `${dalam}, ${angka(x.dilelang)} dari ${angka(x.selesai)} gadai ${nama} yang selesai berakhir dilelang (${p0(x.persen_dilelang)})`;
  const kalimatJ = (j) =>
    `${jumlah(j, j.jenis_barang)}, sedangkan rata-rata semua barang ${p0(rata)}. Jadi ${j.jenis_barang} sekitar ${kali(j.persen_dilelang / rata)} kali lebih sering dilelang.`;
  const kalimatK = (k) =>
    `${jumlah(k, `pinjaman ${k.kelompok}`)}, di atas rata-rata semua gadai (${p0(rata)}). Jadi pinjaman sebesar ini lebih sering tidak ditebus.`;
  // Per jenis dan per pinjaman punya rekomendasi masing-masing sesuai tampilan kartu.
  const perJenis = tampilan !== 'pinjaman';
  const apa = perJenis ? 'jenis barang' : 'besar pinjaman';
  const lanjut = poin(
    'Lanjutkan cara yang sekarang',
    `Tidak ada ${apa} yang lebih sering dilelang. Tetap pantau tiap bulan.`,
  );

  if (filter) {
    const x = (perJenis ? d.per_jenis : d.per_kelompok).find(
      (y) => (perJenis ? y.jenis_barang : y.kelompok) === filter,
    );
    const nama = perJenis ? filter : `pinjaman ${filter}`;
    if (!x?.dilelang) return hasil('E', `Belum ada gadai ${nama} yang dilelang.`, []);
    const pantau = (isi) => poin('Tetap pantau tiap bulan', isi);
    if (x.selesai < MINIMAL_GADAI)
      return hasil(
        'D',
        `${jumlah(x, nama)}. Jumlah gadainya masih sedikit, jadi persennya belum bisa dibandingkan dengan rata-rata.`,
        [pantau('Lihat lagi setelah gadai yang selesai lebih banyak.')],
      );
    const k = posisi(x.persen_dilelang, rata);
    const pembuka = `${jumlah(x, nama)}, ${KATA_POSISI[k]} rata-rata ${p0(rata)}. Sisanya ditebus pemiliknya.`;
    if (k !== 'atas')
      return hasil('D', pembuka, [
        pantau(`Gadai ${nama} tidak lebih sering dilelang dibanding yang lain.`),
      ]);
    if (perJenis)
      return hasil('A', menonjol(x) ? kalimatJ(x) : pembuka, [
        ...(menonjol(x) ? [teliti(filter)] : []),
        P.hubungiAktif(kecil(filter)),
        P.bayarBunga,
      ]);
    return hasil('B', pembuka, [
      ...(besar(x) ? [P.cekRiwayat] : []),
      P.hubungiAktif(nama),
      P.bayarBunga,
    ]);
  }
  const j = perJenis && urut(d.per_jenis).find(menonjol);
  const k = !perJenis && urut(d.per_kelompok).find(kelompokTinggi);
  if (j)
    return hasil('A', kalimatJ(j), [
      teliti(j.jenis_barang),
      P.hubungiAktif(kecil(j.jenis_barang)),
      P.bayarBunga,
    ]);
  if (k)
    return hasil(
      'B',
      kalimatK(k),
      besar(k)
        ? [P.cekRiwayat, P.hubungiAktif(`pinjaman ${k.kelompok}`)]
        : [P.hubungiAktif(`pinjaman ${k.kelompok}`), P.bayarBunga],
    );
  return hasil(
    'D',
    `${dalam}, ${angka(d.dilelang)} dari ${angka(d.selesai)} gadai yang selesai berakhir dilelang (${p0(rata)}). Tidak ada ${apa} yang jauh lebih sering dilelang.`,
    [lanjut],
  );
}

function binning(d, { filter } = {}) {
  const ada = d.kelompok.filter((k) => k.transaksi > 0);
  if (!ada.length) return hasil('E', 'Belum ada gadai di periode ini.', []);
  const terpusat = (k) =>
    k.persen_pinjaman >= PORSI_UANG_TERPUSAT && k.persen_pinjaman >= 2 * k.persen_transaksi;
  const kalimat = (k) =>
    `Gadai ${k.kelompok} hanya ${p0(k.persen_transaksi)} dari semua transaksi, tetapi memegang ${p0(k.persen_pinjaman)} uang yang dipinjamkan. Jadi banyak uang koperasi bergantung pada sedikit gadai besar.`;
  const pantau = (k) =>
    poin(
      `Pantau jatuh tempo pinjaman ${k}`,
      'Hubungi pemiliknya sebelum jatuh tempo supaya uang pinjaman tidak tertahan lama.',
    );
  const poinA = (k) => [
    poin(
      `Taksir pinjaman ${k} dengan dua petugas`,
      'Petugas kedua mengecek ulang kondisi dan nilai barang sebelum uang dicairkan.',
    ),
    P.cekRiwayat,
    pantau(k),
  ];

  if (filter) {
    const k = d.kelompok.find((x) => x.kelompok === filter);
    if (!k?.transaksi) return hasil('E', `Belum ada gadai ${filter}.`, []);
    if (terpusat(k)) return hasil('A', kalimat(k), poinA(k.kelompok));
    return hasil(
      'B',
      `Ada ${angka(k.transaksi)} gadai ${k.kelompok}, ${p0(k.persen_transaksi)} dari semua transaksi, dan memegang ${p0(k.persen_pinjaman)} uang yang dipinjamkan.`,
      [pantau(k.kelompok)],
    );
  }
  const k = ada.find(terpusat);
  if (k) return hasil('A', kalimat(k), poinA(k.kelompok));
  const top = [...ada].sort((a, b) => b.persen_pinjaman - a.persen_pinjaman)[0];
  return hasil(
    'B',
    `Uang pinjaman cukup tersebar. Kelompok terbesar, ${top.kelompok}, memegang ${p0(top.persen_pinjaman)} uang yang dipinjamkan dari ${p0(top.persen_transaksi)} transaksi, jadi tidak ada kelompok yang terlalu dominan.`,
    [pantau(top.kelompok)],
  );
}

function lamaTunggakan(d, { filter } = {}) {
  const total = d.total_menunggak;
  if (!total) return hasil('E', 'Tidak ada gadai yang menunggak.', []);
  const n = (k) => d.lama_telat.find((x) => x.kelompok === k)?.gadai ?? 0;
  const A = [
    poin(
      'Hubungi pemiliknya minggu ini',
      'Mulai dari yang paling lama telat; nomor teleponnya ada di tab Rincian.',
    ),
    P.bayarBunga,
    poin(
      'Siapkan proses lelang sesuai aturan',
      'Untuk pemilik yang tetap tidak bisa dihubungi setelah ditelepon.',
    ),
  ];
  const B = [POIN.tagih, POIN.ingatkanSemua];

  if (filter) {
    if (!n(filter)) return hasil('E', `Tidak ada gadai yang telat ${filter}.`, []);
    const lama = filter === '> 60 hari' ? 'lebih dari 60 hari' : filter;
    const pembuka = `${angka(n(filter))} gadai sudah telat ${lama}, ${p0((n(filter) / total) * 100)} dari ${angka(total)} gadai yang menunggak.`;
    if (filter === '> 60 hari')
      return hasil('A', `${pembuka} Gadai ini paling berisiko berakhir dilelang.`, A);
    if (filter === '1–30 hari')
      return hasil('B', `${pembuka} Gadai ini baru telat dan paling mudah ditagih.`, B);
    return hasil('C', `${pembuka} Tagih sebelum telatnya lewat 60 hari.`, [A[0], B[0]]);
  }
  const persenDari = (k) => (n(k) / total) * 100;
  const lama = persenDari('> 60 hari');
  const baru = persenDari('1–30 hari');
  const pembuka = `Per ${tanggalPendek(d.periode.batas)}, ada ${angka(total)} gadai menunggak: ${p0(baru)} baru telat 1–30 hari, ${p0(persenDari('31–60 hari'))} telat 31–60 hari, dan ${p0(lama)} sudah telat lebih dari 60 hari.`;
  if (lama >= PORSI_LAMA_TELAT)
    return hasil('A', `${pembuka} Banyak yang sudah lama telat, jadi risiko lelang tinggi.`, A);
  if (baru >= PORSI_BARU_TELAT)
    return hasil('B', `${pembuka} Sebagian besar baru telat, jadi masih mudah ditagih.`, B);
  return hasil('C', `${pembuka} Tunggakan tersebar di semua lama telat.`, [A[0], B[0]]);
}

const RFM_POIN = {
  'Aktif Bernilai Tinggi': [
    poin(
      'Layani Aktif Bernilai Tinggi dengan cepat',
      'Dahulukan antrean dan jawab pertanyaan mereka cepat supaya tidak pindah ke tempat lain.',
    ),
  ],
  'Pasif Bernilai Tinggi': [
    poin(
      'Hubungi kembali anggota Pasif Bernilai Tinggi',
      'Mereka dulu sering meminjam besar tetapi sudah lama tidak datang. Tanyakan kabarnya.',
    ),
    poin(
      'Sampaikan cara gadai lewat aplikasi',
      'Jelaskan bahwa estimasi dan pengajuan bisa dimulai dari aplikasi tanpa antre.',
    ),
  ],
  'Aktif Bernilai Rendah': [
    poin(
      'Tawarkan barang lain untuk digadai',
      'Mereka sering datang dengan pinjaman kecil. Sampaikan jenis barang lain yang bisa diterima.',
    ),
  ],
  'Pasif Bernilai Rendah': [
    poin(
      'Kabari bila ada layanan baru',
      'Cukup pesan singkat saat ada layanan atau ketentuan baru.',
    ),
  ],
};

/** Arti tiap segmen dengan bahasa sederhana. */
const ARTI_SEGMEN = {
  'Aktif Bernilai Tinggi': 'Mereka sering menggadai dengan pinjaman besar.',
  'Pasif Bernilai Tinggi': 'Mereka dulu sering meminjam besar, tetapi sudah lama tidak menggadai.',
  'Aktif Bernilai Rendah': 'Mereka sering datang, tetapi pinjamannya kecil.',
  'Pasif Bernilai Rendah': 'Mereka jarang menggadai dan pinjamannya kecil.',
};

function rfm(d, { filter } = {}) {
  if (!d.anggota) return hasil('E', 'Belum ada anggota yang pernah menggadai.', []);
  const s = (nama) => d.segmen.find((x) => x.segmen === nama);
  if (filter) {
    const x = s(filter);
    if (!x?.anggota) return hasil('E', `Belum ada anggota ${filter}.`, []);
    return hasil(
      filter === 'Pasif Bernilai Tinggi' ? 'A' : 'B',
      `${angka(x.anggota)} anggota, ${p0(x.persen_anggota)} dari ${angka(d.anggota)} anggota, masuk ${x.segmen} dan memegang ${p0(x.persen_pinjaman)} total pinjaman. ${ARTI_SEGMEN[x.segmen] ?? ''}`.trim(),
      RFM_POIN[filter] ?? [],
    );
  }
  const pasif = s('Pasif Bernilai Tinggi');
  if (pasif?.anggota)
    return hasil(
      'A',
      `${angka(pasif.anggota)} anggota Pasif Bernilai Tinggi memegang ${p0(pasif.persen_pinjaman)} total pinjaman. ${ARTI_SEGMEN['Pasif Bernilai Tinggi']}`,
      [...RFM_POIN['Pasif Bernilai Tinggi'], ...RFM_POIN['Aktif Bernilai Tinggi']],
    );
  const aktif = s('Aktif Bernilai Tinggi');
  return hasil(
    'B',
    `${angka(aktif?.anggota ?? 0)} anggota Aktif Bernilai Tinggi memegang ${p0(aktif?.persen_pinjaman)} total pinjaman. ${ARTI_SEGMEN['Aktif Bernilai Tinggi']}`,
    RFM_POIN['Aktif Bernilai Tinggi'],
  );
}

function wilayah(d, { filter } = {}) {
  const rm = d.rata_menunggak_persen;
  const rl = d.rata_dilelang_persen;
  if (!d.kecamatan.length || (!rm && !rl))
    return hasil('E', 'Belum ada gadai yang menunggak atau dilelang.', []);
  // Minimal 20 gadai supaya kecamatan kecil tidak memicu rekomendasi.
  const tunggak = (k) => k.gadai_aktif >= MINIMAL_GADAI && k.persen_menunggak >= KALI_MENONJOL * rm;
  const lelang = (k) => k.selesai >= MINIMAL_GADAI && k.persen_dilelang >= KALI_MENONJOL * rl;
  const A = (k) => [
    poin(
      `Utamakan penagihan di Kec. ${k}`,
      'Kunjungi atau hubungi nasabah di kecamatan ini lebih dulu.',
    ),
    poin(
      `Telepon pemilik yang telat di Kec. ${k}`,
      'Nomor teleponnya ada di tab Rincian, urut dari yang paling lama telat.',
    ),
  ];
  const B = (k) =>
    poin(
      `Periksa taksiran barang dari Kec. ${k}`,
      'Barang dari kecamatan ini lebih sering berakhir dilelang. Taksir sesuai kondisi nyata.',
    );
  const kalimatA = (k) =>
    `Di Kec. ${k.kecamatan}, ${p0(k.persen_menunggak)} gadai aktif menunggak, sedangkan rata-rata semua kecamatan ${p0(rm)}. Jadi nasabah di sini sekitar ${kali(k.persen_menunggak / rm)} kali lebih sering telat bayar.`;
  const kalimatB = (k) =>
    `Di Kec. ${k.kecamatan}, ${p0(k.persen_dilelang)} gadai yang selesai berakhir dilelang, sedangkan rata-rata ${p0(rl)}. Jadi barang dari sini sekitar ${kali(k.persen_dilelang / rl)} kali lebih sering dilelang.`;
  const lanjut = poin(
    'Lanjutkan cara yang sekarang',
    'Tidak ada kecamatan yang menonjol. Tetap pantau tiap bulan.',
  );

  if (filter) {
    const k = d.kecamatan.find((x) => x.kecamatan === filter);
    if (!k) return hasil('E', `Belum ada data Kec. ${filter}.`, []);
    const a = tunggak(k);
    const b = lelang(k);
    if (a && b)
      return hasil('C', `${kalimatA(k)} ${kalimatB(k)}`, [...A(k.kecamatan), B(k.kecamatan)]);
    if (a) return hasil('A', kalimatA(k), A(k.kecamatan));
    if (b) return hasil('B', kalimatB(k), [B(k.kecamatan)]);
    // Kecamatan kecil: persennya mudah melonjak, jadi jangan disebut "tidak jauh dari rata-rata".
    const sedikitAktif = k.gadai_aktif < MINIMAL_GADAI;
    const sedikitSelesai = k.selesai < MINIMAL_GADAI;
    const bagianM = sedikitAktif
      ? `baru ada ${angka(k.gadai_aktif)} gadai aktif, terlalu sedikit untuk dibandingkan`
      : `${p0(k.persen_menunggak)} gadai aktif menunggak (rata-rata ${p0(rm)})`;
    const bagianL = sedikitSelesai
      ? `baru ${angka(k.selesai)} gadai yang selesai, terlalu sedikit untuk dibandingkan`
      : `${p0(k.persen_dilelang)} gadai selesai dilelang (rata-rata ${p0(rl)})`;
    const penutup =
      sedikitAktif || sedikitSelesai ? '' : ' Keduanya tidak jauh dari rata-rata semua kecamatan.';
    return hasil('D', `Di Kec. ${k.kecamatan}, ${bagianM}; ${bagianL}.${penutup}`, [
      poin('Tetap pantau kecamatan ini', 'Cek lagi angka tunggakan dan lelangnya tiap bulan.'),
    ]);
  }
  const ka = [...d.kecamatan]
    .filter(tunggak)
    .sort((x, y) => y.persen_menunggak - x.persen_menunggak)[0];
  const kb = [...d.kecamatan]
    .filter(lelang)
    .sort((x, y) => y.persen_dilelang - x.persen_dilelang)[0];
  if (ka && kb)
    return hasil('C', `${kalimatA(ka)} ${kalimatB(kb)}`, [...A(ka.kecamatan), B(kb.kecamatan)]);
  if (ka) return hasil('A', kalimatA(ka), A(ka.kecamatan));
  if (kb) return hasil('B', kalimatB(kb), [B(kb.kecamatan)]);
  return hasil(
    'D',
    `Rata-rata ${p0(rm)} gadai aktif menunggak dan ${p0(rl)} gadai selesai dilelang di tiap kecamatan. Tidak ada kecamatan yang jauh di atas rata-rata.`,
    [lanjut],
  );
}

const ATURAN = {
  tunggakan,
  'transaksi-harian': transaksiHarian,
  'pendapatan-bunga': pendapatanBunga,
  'jenis-barang': jenisBarang,
  penyelesaian,
  binning,
  'lama-tunggakan': lamaTunggakan,
  rfm,
  wilayah,
};

/**
 * @param {string} bagian kunci rincian, mis. 'tunggakan'
 * @param {object} d data grafik dari API
 * @param {{ tampilan?: string, filter?: string|null }} [pilihan]
 */
export function rekomendasi(bagian, d, pilihan) {
  return ATURAN[bagian]?.(d, pilihan) ?? null;
}
