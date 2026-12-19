import { jatuhTempo } from '../../utils/hitung.js';

/**
 * Rumus analitik tanpa basis data, meniru dashboard/notebooks/explanatory-analysis.ipynb.
 * Modul: analitik · Penanggung jawab: Patrich
 *
 * Semua waktu memakai "jam WIB": Date yang nilai UTC-nya = jam dinding WIB (lihat keWib),
 * sehingga hari, tanggal, dan bulan dibaca dengan getUTC*.
 *
 * Bentuk data masukan:
 *   transaksi  { kode, anggota, jenis, pinjaman, gadai, tebus, lelang, bungaTebus }
 *   pembayaran { kode, bayar, bulanSampai, nominal }   hanya status valid
 *   anggota    { anggota, alamat }
 * Status gadai dibaca dari tanggal (tebus/lelang), bukan kolom status, agar periode lampau tetap benar.
 */

const MENIT = 60 * 1000;
const JAM = 60 * MENIT;
const HARI_MS = 24 * JAM;

export const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const URUTAN_HARI = [1, 2, 3, 4, 5, 6, 0]; // Senin..Minggu
export const KELOMPOK_PINJAMAN = ['≤ 1 juta', '1–5 juta', '5–10 juta', '> 10 juta'];
export const KELOMPOK_TELAT = ['1–30 hari', '31–60 hari', '> 60 hari'];
export const SEGMEN_RFM = [
  'Aktif Bernilai Tinggi',
  'Pasif Bernilai Tinggi',
  'Aktif Bernilai Rendah',
  'Pasif Bernilai Rendah',
];
export const MINIMAL_ANGGOTA_WILAYAH = 10;
export const TANPA_KECAMATAN = 'Tidak diketahui';

// ---------- dasar ----------

/** Date (UTC) -> jam WIB (UTC+7, tanpa musim panas). null tetap null. */
export const keWib = (d) => (d == null ? null : new Date(new Date(d).getTime() + 7 * JAM));

/** Jam WIB -> "YYYY-MM-DDTHH:mm:ss+07:00". */
export const isoWib = (w) => `${w.toISOString().slice(0, 19)}+07:00`;

export const awalHari = (w) => Date.UTC(w.getUTCFullYear(), w.getUTCMonth(), w.getUTCDate());
const kunciBulan = (w) => w.toISOString().slice(0, 7);
export const kunciHari = (w) => w.toISOString().slice(0, 10);
const awalBulan = (tahun, bulan0) => new Date(Date.UTC(tahun, bulan0, 1));
export const selesai = (t) => t.tebus ?? t.lelang;

/** Persen a/b dengan 2 desimal; null bila b = 0. */
export const persen = (a, b) => (b ? bulat2((a / b) * 100) : null);
export const bulat2 = (x) => (x == null || Number.isNaN(x) ? null : Math.round(x * 100) / 100);
const bagi = (a, b) => (b ? a / b : null);
export const jumlah = (arr, f = (x) => x) => arr.reduce((s, x) => s + f(x), 0);

/** Median seperti pandas: data genap -> rata-rata dua nilai tengah. */
export function median(arr) {
  if (!arr.length) return null;
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** pd.cut bins [0, 1e6, 5e6, 10e6, inf], inklusif kanan. */
export function kelompokPinjaman(n) {
  if (!(n > 0)) return null;
  if (n <= 1e6) return KELOMPOK_PINJAMAN[0];
  if (n <= 5e6) return KELOMPOK_PINJAMAN[1];
  if (n <= 10e6) return KELOMPOK_PINJAMAN[2];
  return KELOMPOK_PINJAMAN[3];
}

/** pd.cut bins [0, 30, 60, inf], inklusif kanan. */
export function kelompokTelat(hari) {
  if (!(hari > 0)) return null;
  if (hari <= 30) return KELOMPOK_TELAT[0];
  if (hari <= 60) return KELOMPOK_TELAT[1];
  return KELOMPOK_TELAT[2];
}

/** Kecamatan dari alamat, seperti str.extract(r"Kec\. (\w+)"). */
export function kecamatan(alamat) {
  const m = /Kec\. ([\p{L}\p{N}_]+)/u.exec(alamat ?? '');
  return m ? m[1] : TANPA_KECAMATAN;
}

/** Kelompokkan baris per kunci (urutan kunci = urutan pertama muncul). */
function kelompokkan(arr, kunci) {
  const peta = new Map();
  for (const x of arr) {
    const k = kunci(x);
    if (!peta.has(k)) peta.set(k, []);
    peta.get(k).push(x);
  }
  return peta;
}

const urutNama = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// ---------- periode ----------

/**
 * Periode analisis dalam jam WIB.
 * @param {string|undefined} bulanAkhir 'YYYY-MM'; bawaan bulan lalu (WIB)
 * @param {number} jumlahBulan banyak bulan ke belakang, termasuk bulanAkhir
 * @param {Date} [sekarang]
 * @returns {{ dari, sampai, sementara, sebelum, akhir, acuan, bulan: Array<{bulan, awal, sebelum, akhir}> }}
 *   sebelum = batas eksklusif (data dihitung bila waktunya < sebelum)
 *   akhir   = tanggal akhir (pukul 00.00) untuk menghitung hari telat
 *   acuan   = titik hitung recency (23.59 hari terakhir, atau sekarang bila bulan berjalan)
 */
export function periode(bulanAkhir, jumlahBulan, sekarang = new Date()) {
  const kini = keWib(sekarang);
  const bulanIni = kunciBulan(kini);
  const [th, bl] = (
    bulanAkhir ?? kunciBulan(awalBulan(kini.getUTCFullYear(), kini.getUTCMonth() - 1))
  )
    .split('-')
    .map(Number);
  const sementara = `${th}-${String(bl).padStart(2, '0')}` === bulanIni;

  const bulan = [];
  for (let i = jumlahBulan - 1; i >= 0; i -= 1) {
    const awal = awalBulan(th, bl - 1 - i);
    const berikut = awalBulan(th, bl - i);
    const terakhir = i === 0 && sementara;
    bulan.push({
      bulan: kunciBulan(awal),
      awal,
      sebelum: terakhir ? new Date(kini.getTime() + 1) : berikut,
      akhir: terakhir ? new Date(awalHari(kini)) : new Date(berikut.getTime() - HARI_MS),
    });
  }
  const akhir = bulan.at(-1);
  return {
    dari: bulan[0].bulan,
    sampai: akhir.bulan,
    sementara,
    sebelum: akhir.sebelum,
    akhir: akhir.akhir,
    acuan: sementara ? kini : new Date(akhir.akhir.getTime() + 23 * JAM + 59 * MENIT),
    bulan,
  };
}

/** Bagian "periode" pada respons API. */
export const infoPeriode = (p) => ({
  dari: p.dari,
  sampai: p.sampai,
  batas: isoWib(p.sementara ? p.acuan : new Date(p.sebelum.getTime() - 1000)),
  sementara: p.sementara,
});

// ---------- gadai aktif & tunggakan ----------

/** Bulan bunga terbayar terbesar per kode gadai, dari pembayaran sebelum `sebelum`. */
function bulanTerbayar(pembayaran, sebelum) {
  const peta = new Map();
  for (const p of pembayaran) {
    if (p.bayar >= sebelum) continue;
    if (p.bulanSampai > (peta.get(p.kode) ?? 0)) peta.set(p.kode, p.bulanSampai);
  }
  return peta;
}

/**
 * Gadai yang aktif pada tanggal `akhir` (batas data `sebelum`), beserta jatuh tempo menurut
 * bunga yang sudah dibayar saat itu (BR-03) dan hari telat terhadap `akhir`.
 */
export function gadaiAktifPada(transaksi, pembayaran, { akhir, sebelum }) {
  const terbayar = pembayaran ? bulanTerbayar(pembayaran, sebelum) : new Map();
  const hasil = [];
  for (const t of transaksi) {
    const s = selesai(t);
    if (t.gadai >= sebelum || (s && s < sebelum)) continue;
    const bulanTerbayar = terbayar.get(t.kode) ?? 0;
    const tempo = jatuhTempo(new Date(awalHari(t.gadai)), bulanTerbayar);
    const hariTelat = Math.max(0, Math.round((akhir - tempo) / HARI_MS));
    hasil.push({ ...t, bulanTerbayar, jatuhTempo: tempo, hariTelat, menunggak: hariTelat > 0 });
  }
  return hasil;
}

// ---------- BQ1: tunggakan ----------

export function tunggakan({ transaksi, pembayaran }, p) {
  const semua = [];
  const perBulan = p.bulan.map((b) => {
    const aktif = gadaiAktifPada(transaksi, pembayaran, b);
    semua.push(...aktif);
    const telat = aktif.filter((t) => t.menunggak);
    return {
      bulan: b.bulan,
      gadai_aktif: aktif.length,
      menunggak: telat.length,
      persen: persen(telat.length, aktif.length),
      pinjaman_menunggak: jumlah(telat, (t) => t.pinjaman),
    };
  });
  const perJenis = [...kelompokkan(semua, (t) => t.jenis)]
    .map(([jenis, baris]) => {
      const menunggak = baris.filter((t) => t.menunggak).length;
      return {
        jenis_barang: jenis,
        gadai_aktif: baris.length,
        menunggak,
        persen: persen(menunggak, baris.length),
      };
    })
    .sort((a, b) => b.persen - a.persen || urutNama(a.jenis_barang, b.jenis_barang));
  return {
    periode: infoPeriode(p),
    rata_rata_persen: persen(
      jumlah(perBulan, (b) => b.menunggak),
      semua.length,
    ),
    per_bulan: perBulan,
    per_jenis: perJenis,
  };
}

// ---------- BQ2: transaksi harian ----------

/** Aktivitas loket: gadai baru, bayar bunga valid, tebus. */
export function aktivitas({ transaksi, pembayaran }, dari, sebelum) {
  const dalam = (w) => w && w >= dari && w < sebelum;
  const hasil = [];
  for (const t of transaksi) {
    if (dalam(t.gadai)) hasil.push({ waktu: t.gadai, jenis: 'gadai_baru', bunga: 0 });
    if (dalam(t.tebus)) hasil.push({ waktu: t.tebus, jenis: 'tebus', bunga: t.bungaTebus });
  }
  for (const b of pembayaran) {
    if (dalam(b.bayar)) hasil.push({ waktu: b.bayar, jenis: 'bayar_bunga', bunga: b.nominal });
  }
  return hasil;
}

export function transaksiHarian(data, p) {
  const akt = aktivitas(data, p.bulan[0].awal, p.sebelum);
  const tanggalBuka = new Map(); // 'YYYY-MM-DD' -> indeks hari
  const hitung = new Map(URUTAN_HARI.map((h) => [h, { bayar_bunga: 0, gadai_baru: 0, tebus: 0 }]));
  for (const a of akt) {
    const h = a.waktu.getUTCDay();
    tanggalBuka.set(kunciHari(a.waktu), h);
    hitung.get(h)[a.jenis] += 1;
  }
  const buka = new Map(URUTAN_HARI.map((h) => [h, 0]));
  for (const h of tanggalBuka.values()) buka.set(h, buka.get(h) + 1);

  const hariTampil = URUTAN_HARI.filter((h) => h !== 0 || buka.get(0) > 0);
  const rataTotal = new Map(
    hariTampil.map((h) => {
      const c = hitung.get(h);
      return [h, bagi(c.bayar_bunga + c.gadai_baru + c.tebus, buka.get(h))];
    }),
  );
  // tersibuk/tersepi dari nilai belum dibulatkan; seri -> hari yang lebih awal (seperti idxmax)
  const ada = hariTampil.filter((h) => buka.get(h) > 0);
  const pilih = (lebih) =>
    ada.length
      ? HARI[ada.reduce((a, b) => (lebih(rataTotal.get(b), rataTotal.get(a)) ? b : a))]
      : null;
  return {
    periode: infoPeriode(p),
    total_transaksi: akt.length,
    hari_buka: tanggalBuka.size,
    per_hari: hariTampil.map((h) => {
      const n = buka.get(h);
      const c = hitung.get(h);
      return {
        hari: HARI[h],
        hari_buka: n,
        bayar_bunga: bulat2(bagi(c.bayar_bunga, n)),
        gadai_baru: bulat2(bagi(c.gadai_baru, n)),
        tebus: bulat2(bagi(c.tebus, n)),
        total: bulat2(rataTotal.get(h)),
      };
    }),
    tersibuk: pilih((x, y) => x > y),
    tersepi: pilih((x, y) => x < y),
  };
}

// ---------- BQ3: pendapatan bunga ----------

export function pendapatanBunga(data, p) {
  const perBulan = new Map(p.bulan.map((b) => [b.bulan, { bayar_bunga: 0, bunga_tebus: 0 }]));
  for (const a of aktivitas(data, p.bulan[0].awal, p.sebelum)) {
    if (a.jenis !== 'gadai_baru')
      perBulan.get(kunciBulan(a.waktu))[a.jenis === 'tebus' ? 'bunga_tebus' : 'bayar_bunga'] +=
        a.bunga;
  }
  let lalu = null;
  const baris = [...perBulan].map(([bulan, v]) => {
    const total = v.bayar_bunga + v.bunga_tebus;
    const tumbuh = lalu ? bulat2((total / lalu - 1) * 100) : null;
    lalu = total;
    return { bulan, ...v, total, pertumbuhan_persen: tumbuh };
  });
  // Bulan berjalan belum lengkap: tanpa pertumbuhan dan tidak ikut rata-rata/tertinggi/terendah.
  if (p.sementara) baris.at(-1).pertumbuhan_persen = null;
  const lengkap = p.sementara ? baris.slice(0, -1) : baris;
  const total = jumlah(baris, (b) => b.total);
  const pilih = (lebih) => lengkap.reduce((a, b) => (lebih(b.total, a.total) ? b : a));
  const maks = lengkap.length ? pilih((x, y) => x > y) : null;
  const min = lengkap.length ? pilih((x, y) => x < y) : null;
  return {
    periode: infoPeriode(p),
    total,
    rata_rata: lengkap.length ? bulat2(jumlah(lengkap, (b) => b.total) / lengkap.length) : null,
    porsi_bayar_bunga_persen: persen(
      jumlah(baris, (b) => b.bayar_bunga),
      total,
    ),
    tertinggi: maks && { bulan: maks.bulan, total: maks.total },
    terendah: min && { bulan: min.bulan, total: min.total },
    selisih_persen: min?.total ? bulat2((maks.total / min.total - 1) * 100) : null,
    per_bulan: baris,
  };
}

// ---------- BQ4: jenis barang ----------

export function jenisBarang({ transaksi }, p) {
  const aktif = gadaiAktifPada(transaksi, null, p);
  const baris = [...kelompokkan(aktif, (t) => t.jenis)]
    .map(([jenis, b]) => ({
      jenis_barang: jenis,
      gadai_aktif: b.length,
      persen: persen(b.length, aktif.length),
      pinjaman: jumlah(b, (t) => t.pinjaman),
    }))
    // seperti sort_values lalu index[-5:]: jumlah sama -> nama yang lebih akhir menang
    .sort((a, b) => b.gadai_aktif - a.gadai_aktif || urutNama(b.jenis_barang, a.jenis_barang))
    .map((b, i) => ({ ...b, teratas: i < 5 }));
  return {
    periode: infoPeriode(p),
    total_gadai_aktif: aktif.length,
    total_pinjaman: jumlah(aktif, (t) => t.pinjaman),
    lima_teratas_persen: persen(
      jumlah(baris.slice(0, 5), (b) => b.gadai_aktif),
      aktif.length,
    ),
    per_jenis: baris,
  };
}

// ---------- barang masuk ----------

/**
 * Gadai baru per jenis barang dalam periode (tanggal gadai dari awal bulan pertama s.d. batas).
 * Urutan dan "teratas" (lima terbanyak) mengikuti aturan jenisBarang.
 */
export function barangMasuk({ transaksi }, p) {
  const dari = p.bulan[0].awal;
  const masuk = transaksi.filter((t) => t.gadai >= dari && t.gadai < p.sebelum);
  const baris = [...kelompokkan(masuk, (t) => t.jenis)]
    .map(([jenis, b]) => ({
      jenis_barang: jenis,
      gadai_baru: b.length,
      persen: persen(b.length, masuk.length),
      pinjaman: jumlah(b, (t) => t.pinjaman),
    }))
    .sort((a, b) => b.gadai_baru - a.gadai_baru || urutNama(b.jenis_barang, a.jenis_barang))
    .map((b, i) => ({ ...b, teratas: i < 5 }));
  return {
    periode: infoPeriode(p),
    total_gadai_baru: masuk.length,
    total_pinjaman: jumlah(masuk, (t) => t.pinjaman),
    lima_teratas_persen: persen(
      jumlah(baris.slice(0, 5), (b) => b.gadai_baru),
      masuk.length,
    ),
    per_jenis: baris,
  };
}

// ---------- BQ5: penyelesaian ----------

export function penyelesaian({ transaksi }, p) {
  const dari = p.bulan[0].awal;
  const selesaiDalam = transaksi
    .filter((t) => {
      const s = selesai(t);
      return s && s >= dari && s < p.sebelum;
    })
    .map((t) => ({ ...t, dilelang: !t.tebus }));
  const ringkas = (baris) => {
    const dilelang = baris.filter((t) => t.dilelang).length;
    return {
      selesai: baris.length,
      ditebus: baris.length - dilelang,
      dilelang,
      persen_dilelang: persen(dilelang, baris.length),
    };
  };
  const semua = ringkas(selesaiDalam);
  const kelompok = kelompokkan(selesaiDalam, (t) => kelompokPinjaman(t.pinjaman));
  return {
    periode: infoPeriode(p),
    selesai: semua.selesai,
    ditebus: semua.ditebus,
    dilelang: semua.dilelang,
    persen_ditebus: persen(semua.ditebus, semua.selesai),
    persen_dilelang: semua.persen_dilelang,
    per_jenis: [...kelompokkan(selesaiDalam, (t) => t.jenis)]
      .map(([jenis, b]) => ({ jenis_barang: jenis, ...ringkas(b) }))
      .sort(
        (a, b) => b.persen_dilelang - a.persen_dilelang || urutNama(a.jenis_barang, b.jenis_barang),
      ),
    per_kelompok: KELOMPOK_PINJAMAN.map((k) => {
      const r = ringkas(kelompok.get(k) ?? []);
      return {
        kelompok: k,
        selesai: r.selesai,
        dilelang: r.dilelang,
        persen_dilelang: r.persen_dilelang,
      };
    }),
  };
}

// ---------- RFM ----------

/** Kode segmen pada query /rfm/anggota -> nama segmen. */
export const SEGMEN_KODE = {
  'aktif-tinggi': SEGMEN_RFM[0],
  'pasif-tinggi': SEGMEN_RFM[1],
  'aktif-rendah': SEGMEN_RFM[2],
  'pasif-rendah': SEGMEN_RFM[3],
};

/**
 * Nilai RFM dan segmen tiap anggota (dipakai /rfm dan /rfm/anggota agar jumlahnya selalu sama).
 * recency = hari sejak gadai terakhir sampai acuan; batas segmen = median recency & monetary.
 */
export function rfmPerAnggota(transaksi, p) {
  const perAnggota = [
    ...kelompokkan(
      transaksi.filter((t) => t.gadai < p.sebelum),
      (t) => t.anggota,
    ),
  ].map(([anggota, b]) => {
    const terakhir = Math.max(...b.map((t) => t.gadai.getTime()));
    return {
      anggota,
      terakhir: new Date(terakhir),
      recency: Math.floor((p.acuan.getTime() - terakhir) / HARI_MS),
      frequency: b.length,
      monetary: jumlah(b, (t) => t.pinjaman),
      aktif: b.filter((t) => !(selesai(t) && selesai(t) < p.sebelum)).length,
    };
  });
  const batasR = median(perAnggota.map((a) => a.recency));
  const batasM = median(perAnggota.map((a) => a.monetary));
  for (const a of perAnggota) {
    a.segmen = `${a.recency <= batasR ? 'Aktif' : 'Pasif'} Bernilai ${a.monetary >= batasM ? 'Tinggi' : 'Rendah'}`;
  }
  return { perAnggota, batasR, batasM };
}

export function rfm({ transaksi }, p) {
  const { perAnggota, batasR, batasM } = rfmPerAnggota(transaksi, p);
  const totalPinjaman = jumlah(perAnggota, (a) => a.monetary);
  const seg = kelompokkan(perAnggota, (a) => a.segmen);
  return {
    periode: infoPeriode(p),
    anggota: perAnggota.length,
    batas_recency_hari: batasR,
    batas_monetary: batasM,
    segmen: SEGMEN_RFM.map((s) => {
      const b = seg.get(s) ?? [];
      const pinjaman = jumlah(b, (a) => a.monetary);
      return {
        segmen: s,
        anggota: b.length,
        persen_anggota: persen(b.length, perAnggota.length),
        rata_recency: bulat2(
          bagi(
            jumlah(b, (a) => a.recency),
            b.length,
          ),
        ),
        rata_frequency: bulat2(
          bagi(
            jumlah(b, (a) => a.frequency),
            b.length,
          ),
        ),
        pinjaman,
        persen_pinjaman: persen(pinjaman, totalPinjaman),
      };
    }),
  };
}

/**
 * Daftar anggota satu segmen RFM, urut total pinjaman terbesar.
 * @param {{ transaksi, anggota: Array<{ anggota, kode, nama, telepon }> }} data
 * @param {string} segmen nama segmen, mis. 'Pasif Bernilai Tinggi'
 */
export function rfmAnggota({ transaksi, anggota }, p, segmen) {
  const profil = new Map(anggota.map((a) => [a.anggota, a]));
  const baris = rfmPerAnggota(transaksi, p)
    .perAnggota.filter((a) => a.segmen === segmen)
    .map((a) => {
      const pr = profil.get(a.anggota);
      return {
        kode_anggota: pr?.kode ?? null,
        nama: pr?.nama ?? null,
        nomor_telepon: pr?.telepon ?? null,
        gadai_terakhir: kunciHari(a.terakhir),
        hari_sejak: a.recency,
        jumlah_gadai: a.frequency,
        total_pinjaman: a.monetary,
        gadai_aktif: a.aktif,
      };
    })
    .sort(
      (a, b) =>
        b.total_pinjaman - a.total_pinjaman || urutNama(a.kode_anggota ?? '', b.kode_anggota ?? ''),
    );
  return { periode: infoPeriode(p), segmen, jumlah: baris.length, anggota: baris };
}

// ---------- Binning ----------

export function binning({ transaksi, pembayaran }, p) {
  const semua = transaksi.filter((t) => t.gadai < p.sebelum);
  const totalPinjaman = jumlah(semua, (t) => t.pinjaman);
  const kelompok = kelompokkan(semua, (t) => kelompokPinjaman(t.pinjaman));
  const menunggak = gadaiAktifPada(transaksi, pembayaran, p).filter((t) => t.menunggak);
  const telat = kelompokkan(menunggak, (t) => kelompokTelat(t.hariTelat));
  return {
    periode: infoPeriode(p),
    kelompok: KELOMPOK_PINJAMAN.map((k) => {
      const b = kelompok.get(k) ?? [];
      const pinjaman = jumlah(b, (t) => t.pinjaman);
      return {
        kelompok: k,
        transaksi: b.length,
        persen_transaksi: persen(b.length, semua.length),
        pinjaman,
        persen_pinjaman: persen(pinjaman, totalPinjaman),
      };
    }),
    total_menunggak: menunggak.length,
    lama_telat: KELOMPOK_TELAT.map((k) => ({ kelompok: k, gadai: telat.get(k)?.length ?? 0 })),
  };
}

// ---------- Wilayah ----------

export function wilayah({ transaksi, pembayaran, anggota }, p) {
  const kec = new Map(anggota.map((a) => [a.anggota, kecamatan(a.alamat)]));
  const semua = transaksi.filter((t) => t.gadai < p.sebelum);
  const aktif = new Map(gadaiAktifPada(transaksi, pembayaran, p).map((t) => [t.kode, t.menunggak]));
  const sudahSelesai = (t) => {
    const s = selesai(t);
    return s && s < p.sebelum;
  };
  const dilelang = (t) => sudahSelesai(t) && !t.tebus;

  const baris = [...kelompokkan(semua, (t) => kec.get(t.anggota) ?? TANPA_KECAMATAN)].map(
    ([nama, b]) => {
      const aktifDi = b.filter((t) => aktif.has(t.kode));
      const menunggak = aktifDi.filter((t) => aktif.get(t.kode)).length;
      const nSelesai = b.filter(sudahSelesai).length;
      const nLelang = b.filter(dilelang).length;
      return {
        kecamatan: nama,
        anggota: new Set(b.map((t) => t.anggota)).size,
        transaksi: b.length,
        persen_transaksi: persen(b.length, semua.length),
        gadai_aktif: aktifDi.length,
        menunggak,
        persen_menunggak: persen(menunggak, aktifDi.length),
        selesai: nSelesai,
        dilelang: nLelang,
        persen_dilelang: persen(nLelang, nSelesai),
      };
    },
  );
  const tampil = baris
    .filter((b) => b.anggota >= MINIMAL_ANGGOTA_WILAYAH)
    .sort((a, b) => b.transaksi - a.transaksi || urutNama(a.kecamatan, b.kecamatan));
  const nAktif = aktif.size;
  const nMenunggak = [...aktif.values()].filter(Boolean).length;
  return {
    periode: infoPeriode(p),
    minimal_anggota: MINIMAL_ANGGOTA_WILAYAH,
    porsi_ditampilkan_persen: persen(
      jumlah(tampil, (b) => b.transaksi),
      semua.length,
    ),
    rata_menunggak_persen: persen(nMenunggak, nAktif),
    rata_dilelang_persen: persen(semua.filter(dilelang).length, semua.filter(sudahSelesai).length),
    kecamatan: tampil,
  };
}

/**
 * Daftar bagian analitik: fungsi hitung, data yang dibutuhkan, dan bawaan jumlah bulan.
 * snapshot = dihitung per batas (akhir bulan_akhir) saja, jadi jumlah_bulan tidak dipakai
 * dan periodenya satu bulan (dari = sampai).
 */
export const BAGIAN = {
  tunggakan: { hitung: tunggakan, butuh: ['pembayaran'], bulan: 6 },
  'transaksi-harian': { hitung: transaksiHarian, butuh: ['pembayaran'], bulan: 6 },
  'pendapatan-bunga': { hitung: pendapatanBunga, butuh: ['pembayaran'], bulan: 12 },
  'jenis-barang': { hitung: jenisBarang, butuh: [], bulan: 1, snapshot: true },
  penyelesaian: { hitung: penyelesaian, butuh: [], bulan: 6 },
  rfm: { hitung: rfm, butuh: [], bulan: 1, snapshot: true },
  binning: { hitung: binning, butuh: ['pembayaran'], bulan: 1, snapshot: true },
  wilayah: { hitung: wilayah, butuh: ['pembayaran', 'anggota'], bulan: 1, snapshot: true },
  'barang-masuk': { hitung: barangMasuk, butuh: [], bulan: 6 },
};
