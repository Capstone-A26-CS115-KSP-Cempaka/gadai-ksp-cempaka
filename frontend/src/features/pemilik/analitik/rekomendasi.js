import { angka, namaBulan, nominal, persen, tanggalPendek } from './format.js';

/**
 * Rekomendasi tindakan per grafik untuk tab Rekomendasi di pop-up dan panel di kartu.
 * Kondisi dipilih dari data grafik (respons API yang sama dengan kartu). Kalimat pembuka hanya
 * berisi data; poin (maks. 4) berupa tindakan dengan bahasa sederhana dan tidak mengubah aturan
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

/** 'Perhiasan Emas' → 'perhiasan emas'; singkatan seperti 'TV' tetap. */
const kecil = (n) => (n === n.toUpperCase() ? n : n.toLowerCase());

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
  const pembukaA = (j) =>
    `${dalam(d)}, ${persen(j.persen, 0)} gadai ${j.jenis_barang} telat bayar, sekitar ${kali(j.persen / rata)} kali lipat rata-rata semua barang.`;
  const menonjol = (j) => j && j.persen >= KALI_MENONJOL * rata && j.gadai_aktif >= MINIMAL_GADAI;

  // Filter satu jenis: rekomendasi khusus jenis itu.
  if (filter && tampilan !== 'bulan') {
    const j = d.per_jenis.find((x) => x.jenis_barang === filter);
    if (!j?.menunggak) return hasil('E', `Belum ada gadai ${filter} yang telat bayar.`, []);
    if (menonjol(j)) return hasil('A', pembukaA(j), poinA(j.jenis_barang));
    const pembuka = `${dalam(d)}, ${persen(j.persen, 0)} gadai ${j.jenis_barang} telat bayar, ${j.persen > rata ? 'di atas' : 'di bawah'} rata-rata semua barang.`;
    return j.persen > rata
      ? hasil('B', pembuka, [POIN.ingatkanSemua, POIN.tagih])
      : hasil('D', pembuka, [POIN.lanjutkan]);
  }

  // Filter satu bulan: bandingkan bulan itu dengan rata-rata periode.
  if (filter) {
    const b = bulan.find((x) => x.bulan === filter);
    if (!b?.menunggak)
      return hasil('E', `Pada ${namaBulan(filter)} belum ada gadai yang telat bayar.`, []);
    const pembuka = `Pada ${namaBulan(b.bulan)}, ${persen(b.persen, 0)} gadai telat bayar, ${b.persen > rata ? 'di atas' : 'di bawah'} rata-rata ${d.per_bulan.length} bulan.`;
    return b.persen > rata
      ? hasil('B', pembuka, [POIN.ingatkanSemua, POIN.tagih])
      : hasil('D', pembuka, [POIN.lanjutkan]);
  }

  const top = d.per_jenis[0];
  const [b3, b2, b1] = bulan.slice(-3);
  const naik = b3 && b3.persen < b2.persen && b2.persen < b1.persen && b1.persen > rata;
  const a = menonjol(top);
  const kalimatNaik = (awal) =>
    `${awal} naik dua bulan berturut-turut, dari ${persen(b3?.persen, 0)} menjadi ${persen(b1?.persen, 0)} pada ${b1 && namaBulan(b1.bulan)}.`;

  if (a && naik)
    return hasil('C', `${pembukaA(top)} ${kalimatNaik('Tunggakan juga')}`, [
      POIN.teliti(top.jenis_barang),
      POIN.ingatkanAwal,
      POIN.tagih,
    ]);
  if (a) return hasil('A', pembukaA(top), poinA(top.jenis_barang));
  if (naik)
    return hasil('B', kalimatNaik('Gadai yang telat bayar'), [POIN.ingatkanSemua, POIN.tagih]);
  const akhir = bulan.at(-1);
  if (akhir && akhir.persen < rata) {
    const turun = bulan.length > 1 && akhir.persen < bulan.at(-2).persen;
    return hasil(
      'D',
      turun
        ? `Gadai yang telat turun menjadi ${persen(akhir.persen, 0)} pada ${namaBulan(akhir.bulan)}, di bawah rata-rata ${d.per_bulan.length} bulan terakhir.`
        : `Pada ${namaBulan(akhir.bulan)}, ${persen(akhir.persen, 0)} gadai telat bayar, di bawah rata-rata ${d.per_bulan.length} bulan terakhir.`,
      [POIN.lanjutkan],
    );
  }
  // Bulan terakhir di atas rata-rata tanpa jenis menonjol atau kenaikan beruntun: pola B.
  return hasil(
    'B',
    `Pada ${namaBulan(akhir.bulan)}, ${persen(akhir.persen, 0)} gadai telat bayar, di atas rata-rata ${d.per_bulan.length} bulan terakhir.`,
    [POIN.ingatkanSemua, POIN.tagih],
  );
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
const banding = (x, rata) => (x > rata ? 'di atas' : 'di bawah');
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

  if (filter) {
    const h = d.per_hari.find((x) => x.hari === filter);
    if (!h?.total) return hasil('E', `Belum ada transaksi di hari ${filter}.`, []);
    const pembuka = `Hari ${h.hari} rata-rata ${angka(h.total, 1)} transaksi per hari buka, ${banding(h.total, rata)} rata-rata semua hari.`;
    return h.total > rata
      ? hasil('A', pembuka, [tambah(h.hari), kas(h.hari)])
      : hasil('B', pembuka, [rekap(h.hari)]);
  }
  const lebih = (sibuk.total / sepi.total - 1) * 100;
  const pembuka = `Hari ${sibuk.hari} rata-rata ${angka(sibuk.total, 1)} transaksi per hari buka, ${p0(lebih)} lebih ramai dari hari ${sepi.hari}.`;
  if (sibuk.total >= KALI_HARI_SIBUK * sepi.total)
    return hasil('A', pembuka, [tambah(sibuk.hari), kas(sibuk.hari), rekap(sepi.hari)]);
  return hasil('B', pembuka, [
    poin(
      'Pertahankan jumlah petugas',
      'Transaksi tiap hari hampir sama, jadwal petugas sekarang sudah cukup.',
    ),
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

  if (filter) {
    const b = d.per_bulan.find((x) => x.bulan === filter);
    if (!b?.total) return hasil('E', `Belum ada pendapatan bunga pada ${namaBulan(filter)}.`, []);
    if (!lengkap.includes(b))
      return hasil(
        'E',
        `${namaBulan(b.bulan)} belum selesai; angkanya baru sampai ${tanggalPendek(d.periode.batas)}.`,
        [],
      );
    const pembuka = `Pendapatan bunga ${namaBulan(b.bulan)} ${nominal(b.total)}, ${banding(b.total, rata)} rata-rata ${n} bulan.`;
    return b.total < rata ? hasil('A', pembuka, poinTurun) : hasil('D', pembuka, poinNaik);
  }
  const [b1, b2] = [lengkap.at(-1), lengkap.at(-2)];
  if (!b1) return hasil('E', 'Belum ada bulan yang lengkap untuk dibandingkan.', []);
  if (b1.total < rata) {
    const turun = b2 && b1.total < b2.total;
    return hasil(
      'A',
      turun
        ? `Pendapatan bunga ${namaBulan(b1.bulan)} ${nominal(b1.total)}, turun ${p0((1 - b1.total / b2.total) * 100)} dari ${namaBulan(b2.bulan)} dan di bawah rata-rata ${n} bulan.`
        : `Pendapatan bunga ${namaBulan(b1.bulan)} ${nominal(b1.total)}, di bawah rata-rata ${n} bulan.`,
      tebus ? [...poinTurun, poinTebus] : poinTurun,
    );
  }
  if (tebus)
    return hasil(
      'B',
      `Hanya ${p0(d.porsi_bayar_bunga_persen)} pendapatan bunga berasal dari bayar bunga bulanan; sisanya dibayar saat menebus.`,
      [ingatkan, poinTebus],
    );
  return hasil(
    'D',
    `Pendapatan bunga ${namaBulan(b1.bulan)} ${nominal(b1.total)}, di atas rata-rata ${n} bulan.`,
    poinNaik,
  );
}

function jenisBarang(d, { filter } = {}) {
  if (!d.total_gadai_aktif) return hasil('E', 'Belum ada barang yang tersimpan.', []);
  const rak = (j) =>
    poin(
      `Siapkan rak khusus untuk ${kecil(j)}`,
      'Barang yang paling banyak sebaiknya punya tempat sendiri supaya mudah dicari saat ditebus.',
    );
  const cek = (j) =>
    poin(
      `Periksa kondisi ${kecil(j)} tiap bulan`,
      `${CEK_KONDISI[j] ?? CEK_UMUM}, catat dan kabari pemiliknya.`,
    );

  if (filter) {
    const j = d.per_jenis.find((x) => x.jenis_barang === filter);
    if (!j?.gadai_aktif) return hasil('E', `Belum ada ${filter} yang tersimpan.`, []);
    const pembuka = `${angka(j.gadai_aktif)} ${j.jenis_barang} tersimpan, ${p0(j.persen)} dari semua barang, dengan pinjaman ${nominal(j.pinjaman)}.`;
    return j.persen >= PORSI_JENIS_DOMINAN
      ? hasil('A', pembuka, [rak(j.jenis_barang), cek(j.jenis_barang)])
      : hasil('B', pembuka, [cek(j.jenis_barang)]);
  }
  const top = d.per_jenis[0];
  if (top.persen >= PORSI_JENIS_DOMINAN)
    return hasil('A', `${p0(top.persen)} barang yang tersimpan adalah ${top.jenis_barang}.`, [
      rak(top.jenis_barang),
      cek(top.jenis_barang),
    ]);
  const tiga = d.per_jenis.slice(0, 3);
  return hasil(
    'B',
    `Tiga jenis terbanyak, ${daftar(
      tiga.map((j) => j.jenis_barang),
      'dan',
    )}, mengisi ${p0(tiga.reduce((a, j) => a + j.persen, 0))} barang yang tersimpan.`,
    [
      poin(
        'Atur rak menurut tiga jenis terbanyak',
        `Kelompokkan ${daftar(
          tiga.map((j) => kecil(j.jenis_barang)),
          'dan',
        )} di rak terdekat dari loket.`,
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
  const besar = (x) =>
    PINJAMAN_BESAR.includes(x.kelompok) && x.selesai >= MINIMAL_GADAI && x.persen_dilelang > rata;
  const urut = (arr) => [...arr].sort((a, b) => b.persen_dilelang - a.persen_dilelang);
  const kalimatJ = (j) =>
    `${dalam}, ${p0(j.persen_dilelang)} gadai ${j.jenis_barang} yang selesai berakhir dilelang, sekitar ${kali(j.persen_dilelang / rata)} kali lipat rata-rata semua barang.`;
  const kalimatK = (k) =>
    `Gadai pinjaman ${k.kelompok} yang dilelang ${p0(k.persen_dilelang)}, di atas rata-rata ${p0(rata)}.`;
  const lanjut = poin(
    'Lanjutkan cara yang sekarang',
    'Tidak ada jenis barang atau besar pinjaman yang lebih sering dilelang. Tetap pantau tiap bulan.',
  );

  if (filter) {
    const perJenis = tampilan !== 'pinjaman';
    const x = (perJenis ? d.per_jenis : d.per_kelompok).find(
      (y) => (perJenis ? y.jenis_barang : y.kelompok) === filter,
    );
    const nama = perJenis ? filter : `pinjaman ${filter}`;
    if (!x?.dilelang) return hasil('E', `Belum ada gadai ${nama} yang dilelang.`, []);
    const pembuka = `${dalam}, ${p0(x.persen_dilelang)} gadai ${nama} yang selesai berakhir dilelang, ${banding(x.persen_dilelang, rata)} rata-rata.`;
    if (x.persen_dilelang <= rata) return hasil('D', pembuka, [lanjut]);
    if (perJenis)
      return hasil('A', menonjol(x) ? kalimatJ(x) : pembuka, [
        ...(menonjol(x) ? [teliti(filter)] : []),
        P.hubungiAktif(kecil(filter)),
        P.bayarBunga,
      ]);
    return hasil('B', pembuka, [
      ...(PINJAMAN_BESAR.includes(filter) ? [P.cekRiwayat] : []),
      P.hubungiAktif(nama),
      P.bayarBunga,
    ]);
  }
  const j = urut(d.per_jenis).find(menonjol);
  const k = urut(d.per_kelompok).find(besar);
  if (j && k)
    return hasil('C', `${kalimatJ(j)} ${kalimatK(k)}`, [
      teliti(j.jenis_barang),
      P.hubungiAktif(kecil(j.jenis_barang)),
      P.cekRiwayat,
    ]);
  if (j)
    return hasil('A', kalimatJ(j), [
      teliti(j.jenis_barang),
      P.hubungiAktif(kecil(j.jenis_barang)),
      P.bayarBunga,
    ]);
  if (k) return hasil('B', kalimatK(k), [P.cekRiwayat, P.hubungiAktif(`pinjaman ${k.kelompok}`)]);
  return hasil(
    'D',
    `${dalam}, ${p0(rata)} gadai yang selesai berakhir dilelang, tanpa jenis atau besar pinjaman yang menonjol.`,
    [lanjut],
  );
}

function binning(d, { filter } = {}) {
  const ada = d.kelompok.filter((k) => k.transaksi > 0);
  if (!ada.length) return hasil('E', 'Belum ada gadai di periode ini.', []);
  const terpusat = (k) =>
    k.persen_pinjaman >= PORSI_UANG_TERPUSAT && k.persen_pinjaman >= 2 * k.persen_transaksi;
  const kalimat = (k) =>
    `Gadai ${k.kelompok} hanya ${p0(k.persen_transaksi)} dari transaksi, tetapi memegang ${p0(k.persen_pinjaman)} uang yang dipinjamkan.`;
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
      `Gadai ${k.kelompok} mencakup ${p0(k.persen_transaksi)} transaksi dan ${p0(k.persen_pinjaman)} uang yang dipinjamkan.`,
      [pantau(k.kelompok)],
    );
  }
  const k = ada.find(terpusat);
  if (k) return hasil('A', kalimat(k), poinA(k.kelompok));
  const top = [...ada].sort((a, b) => b.persen_pinjaman - a.persen_pinjaman)[0];
  return hasil(
    'B',
    `Uang pinjaman cukup tersebar; kelompok terbesar, ${top.kelompok}, memegang ${p0(top.persen_pinjaman)}.`,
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
    const pembuka = `${angka(n(filter))} gadai telat ${filter}, ${p0((n(filter) / total) * 100)} dari yang menunggak.`;
    if (filter === '> 60 hari') return hasil('A', pembuka, A);
    if (filter === '1–30 hari') return hasil('B', pembuka, B);
    return hasil('C', pembuka, [A[0], B[0]]);
  }
  const lama = (n('> 60 hari') / total) * 100;
  const baru = (n('1–30 hari') / total) * 100;
  const pembuka = `Dari ${angka(total)} gadai menunggak per ${tanggalPendek(d.periode.batas)}, ${p0(lama)} sudah telat lebih dari 60 hari dan ${p0(baru)} baru telat 1–30 hari.`;
  if (lama >= PORSI_LAMA_TELAT) return hasil('A', pembuka, A);
  if (baru >= PORSI_BARU_TELAT) return hasil('B', pembuka, B);
  return hasil('C', pembuka, [A[0], B[0]]);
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

function rfm(d, { filter } = {}) {
  if (!d.anggota) return hasil('E', 'Belum ada anggota yang pernah menggadai.', []);
  const s = (nama) => d.segmen.find((x) => x.segmen === nama);
  if (filter) {
    const x = s(filter);
    if (!x?.anggota) return hasil('E', `Belum ada anggota ${filter}.`, []);
    return hasil(
      filter === 'Pasif Bernilai Tinggi' ? 'A' : 'B',
      `${angka(x.anggota)} anggota, ${p0(x.persen_anggota)} dari semua anggota, masuk ${x.segmen} dan memegang ${p0(x.persen_pinjaman)} total pinjaman.`,
      RFM_POIN[filter] ?? [],
    );
  }
  const pasif = s('Pasif Bernilai Tinggi');
  if (pasif?.anggota)
    return hasil(
      'A',
      `${angka(pasif.anggota)} anggota Pasif Bernilai Tinggi memegang ${p0(pasif.persen_pinjaman)} total pinjaman, tetapi sudah lama tidak menggadai.`,
      [...RFM_POIN['Pasif Bernilai Tinggi'], ...RFM_POIN['Aktif Bernilai Tinggi']],
    );
  const aktif = s('Aktif Bernilai Tinggi');
  return hasil(
    'B',
    `${angka(aktif?.anggota ?? 0)} anggota Aktif Bernilai Tinggi memegang ${p0(aktif?.persen_pinjaman)} total pinjaman.`,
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
    `Di Kec. ${k.kecamatan}, ${p0(k.persen_menunggak)} gadai aktif menunggak, sekitar ${kali(k.persen_menunggak / rm)} kali lipat rata-rata semua kecamatan.`;
  const kalimatB = (k) =>
    `Di Kec. ${k.kecamatan}, ${p0(k.persen_dilelang)} gadai selesai berakhir dilelang, sekitar ${kali(k.persen_dilelang / rl)} kali lipat rata-rata.`;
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
    return hasil(
      'D',
      `Di Kec. ${k.kecamatan}, ${p0(k.persen_menunggak)} gadai aktif menunggak dan ${p0(k.persen_dilelang)} gadai selesai dilelang, tidak jauh dari rata-rata.`,
      [lanjut],
    );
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
    `Rata-rata ${p0(rm)} gadai aktif menunggak dan ${p0(rl)} gadai selesai dilelang, tanpa kecamatan yang menonjol.`,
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
