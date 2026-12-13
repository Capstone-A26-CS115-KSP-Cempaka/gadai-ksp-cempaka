/**
 * Simulasi pengisi kekosongan data (tanpa basis data, hasil sama untuk benih yang sama).
 * Dipakai prisma/seed-sintetis.js. Penanggung jawab: tim Data Science.
 *
 * Data historis berhenti di `potong`, sedangkan aplikasi berjalan di hari ini. Simulasi meneruskan
 * kegiatan setiap gadai dari riwayat anggotanya sendiri (keterlambatan bayar, lama gadai, barang),
 * lalu menambah gadai baru dengan laju 6 bulan terakhir:
 *   1. Disimulasikan sampai hari ini + `horizonHari` (bawaan 14 hari).
 *   2. Yang terjadi sampai akhir hari sebelum `hariIni` (G) disimpan apa adanya. `hariIni` adalah
 *      tanggal acuan tetap dari seed-sintetis.js, bukan tanggal menjalankan.
 *   3. Bunga yang akan dibayar dalam `horizonHari` ke depan dicatat sebagai bayar di muka
 *      (BR-03) pada 28 hari terakhir sebelum G, supaya tampilan tetap wajar selama itu tanpa
 *      mengisi tanggal masa depan. Tebus, lelang, dan gadai baru setelah G tidak dicatat.
 * Semua tanggal jatuh tempo memakai aturan aplikasi (utils/hitung.js, tanggal WIB).
 * Hari bayar dan hari tebus mengikuti pola hari historis (Senin paling ramai, Minggu tutup).
 */
import {
  biayaTebus,
  bulanBerjalan,
  bulanTertunggak,
  bungaBulanan,
  tambahBulan,
} from '../../src/utils/hitung.js';

export const HARI = 86_400_000;
const JAM = 3_600_000;
const JAM_WIB = 7 * JAM;
/**
 * Rentang bayar di muka: 28 hari terakhir sebelum G. Dibuat lebar supaya pembayaran tambahan
 * tidak menumpuk di beberapa hari terakhir (grafik transaksi harian tetap wajar).
 */
const HARI_BAYAR_DI_MUKA = 28;
/** Batas percobaan saat memilih tanggal menurut pola hari. */
const COBA_TANGGAL = 30;

/** Tanggal kalender WIB sebagai Date tengah malam UTC (sama dengan pengajuan.peninjauan.js). */
export const tanggalWib = (w) => {
  const x = new Date(w.getTime() + JAM_WIB);
  return new Date(Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate()));
};
/** Instan pada pukul `jam` (boleh pecahan) WIB di tanggal WIB `tgl`. */
export const padaJamWib = (tgl, jam) => new Date(tgl.getTime() - JAM_WIB + Math.round(jam * JAM));
/** Detik terakhir tanggal WIB `tgl`. */
export const akhirHariWib = (tgl) => new Date(tgl.getTime() - JAM_WIB + HARI - 1);
const tambahHari = (tgl, n) => new Date(tgl.getTime() + n * HARI);
/** Koperasi tutup hari Minggu (data historis tidak punya kegiatan hari Minggu). */
const bukaBerikutnya = (tgl) => (tgl.getUTCDay() === 0 ? tambahHari(tgl, 1) : tgl);

/** Pembangkit acak berbenih (mulberry32) beserta alat bantunya. */
export function pembangkitAcak(benih) {
  let s = Number(benih) >>> 0;
  const acak = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pilih = (a) => a[Math.floor(acak() * a.length)];
  const poisson = (l) => {
    let k = 0;
    let p = 1;
    const batas = Math.exp(-l);
    do {
      k++;
      p *= acak();
    } while (p > batas);
    return k - 1;
  };
  const pilihBobot = (item, bobot) => {
    const total = bobot.reduce((a, b) => a + b, 0);
    let r = acak() * total;
    for (let i = 0; i < item.length; i++) {
      r -= bobot[i];
      if (r <= 0) return item[i];
    }
    return item.at(-1);
  };
  return { acak, pilih, poisson, pilihBobot };
}

/** Alat hitung satu gadai menurut aturan aplikasi. */
export const tglGadai = (t) => tanggalWib(t.tanggal_gadai);
/** Jatuh tempo bulan ke-n (tanggal WIB). */
export const jt = (t, n) => tambahBulan(tglGadai(t), n);
/** Bulan terbayar per instan D (pembayaran valid sampai D). */
export const terbayar = (t, D) => {
  let m = 0;
  for (const b of t.bayar) if (b.tanggal_bayar <= D && b.bulan_sampai > m) m = b.bulan_sampai;
  return m;
};
const aktifPada = (t, D) =>
  t.tanggal_gadai <= D && !(t.tebus && t.tebus <= D) && !(t.lelang && t.lelang <= D);

/**
 * Penanda tiap gadai aktif pada instan D, sama dengan pemantauan.service.js (tanpa bukti menunggu).
 * @returns {{ aktif, lancar, jatuh_tempo, menunggak, batas_lelang, siap_lelang, pokok, persen_bermasalah }}
 */
export function potret(transaksi, D, { ambang = 7, batasLelang = 4 } = {}) {
  const hari = tanggalWib(D);
  const r = {
    aktif: 0,
    lancar: 0,
    jatuh_tempo: 0,
    menunggak: 0,
    batas_lelang: 0,
    siap_lelang: 0,
    pokok: 0,
  };
  for (const t of transaksi) {
    if (!aktifPada(t, D)) continue;
    r.aktif++;
    r.pokok += t.pinjaman;
    const paid = terbayar(t, D);
    const n = bulanTertunggak(tglGadai(t), paid, hari);
    const sisa = Math.round((jt(t, paid + 1) - hari) / HARI);
    if (n >= batasLelang) r.siap_lelang++;
    else if (n === batasLelang - 1) r.batas_lelang++;
    else if (n > 0) r.menunggak++;
    else if (sisa <= ambang) r.jatuh_tempo++;
    else r.lancar++;
  }
  const bermasalah = r.menunggak + r.batas_lelang + r.siap_lelang;
  r.persen_bermasalah = r.aktif ? +((100 * bermasalah) / r.aktif).toFixed(1) : 0;
  return r;
}

/** Salinan kerja: hanya data sampai `potong` (data lain setelahnya diabaikan). */
function salinSampai(transaksi, potong) {
  return transaksi
    .filter((t) => t.tanggal_gadai <= potong)
    .map((t) => ({
      ...t,
      tebus: t.tebus && t.tebus <= potong ? t.tebus : null,
      lelang: t.lelang && t.lelang <= potong ? t.lelang : null,
      bayar: t.bayar.filter((b) => b.tanggal_bayar <= potong),
    }));
}

/**
 * Menjalankan simulasi.
 * @param {object} p
 * @param {object[]} p.transaksi gadai historis: { id, kode, anggota_id, tanggal_gadai, pinjaman,
 *   bunga_persen, tebus, lelang, hasil_lelang, metode_tebus, pengajuan_id, bayar: [{ tanggal_bayar,
 *   bulan_dari, bulan_sampai, metode }] }
 * @param {object[]} p.pengajuan pengajuan historis: { id, anggota_id, status, diajukan_pada, ditinjau_pada }
 * @param {Set<number>} p.anggotaAktif anggota berstatus aktif (boleh dapat gadai baru)
 * @param {Date} p.potong instan terakhir data historis
 * @param {Date} p.hariIni tanggal WIB hari seeder dijalankan (tengah malam UTC)
 * @param {number} [p.horizonHari] lama tampilan dijaga wajar
 * @param {number} p.benih
 * @param {{ bunga_persen: number, ambang: number, batasLelang: number }} p.parameter
 */
export function simulasikan({
  transaksi,
  pengajuan,
  anggotaAktif,
  potong,
  hariIni,
  horizonHari = 14,
  benih,
  parameter,
}) {
  const { acak, pilih, poisson, pilihBobot } = pembangkitAcak(benih);
  const G = akhirHariWib(tambahHari(hariIni, -1)); // akhir kemarin: batas data yang disimpan
  const AKHIR = akhirHariWib(tambahHari(hariIni, horizonHari - 1)); // ujung simulasi: hari ini + (horizon − 1)
  if (G <= potong) throw new Error('Tidak ada kekosongan: data historis sudah sampai kemarin.');
  const kerja = salinSampai(transaksi, potong);

  // ---------- pola dari riwayat sampai potong ----------
  const pola = new Map();
  const P = (a) => {
    if (!pola.has(a)) pola.set(a, { lag: [], k: [], durasi: [], barang: [], gadai: [] });
    return pola.get(a);
  };
  const umum = {
    lag: [],
    k: [],
    durasi: [],
    tundaLelang: [],
    bulanSebelumMacet: [],
    ikutTebus: [],
    kMenurutM: {},
    rasioLelang: [],
  };
  const jamBayar = new Array(24).fill(0);
  const hariGadai = new Array(7).fill(0);
  const hariBayar = new Array(7).fill(0);
  const hariTebus = new Array(7).fill(0);
  let transfer = 0;
  let semuaBayar = 0;
  let tebusTransfer = 0;
  let semuaTebus = 0;
  const setahunLalu = new Date(potong.getTime() - 365 * HARI);
  for (const t of kerja) {
    const p = P(t.anggota_id);
    p.gadai.push(t.tanggal_gadai);
    if (t.tebus) p.barang.push(t);
    hariGadai[tglGadai(t).getUTCDay()]++;
    for (const b of t.bayar) {
      const lag = (tanggalWib(b.tanggal_bayar) - jt(t, b.bulan_dari)) / HARI;
      const k = b.bulan_sampai - b.bulan_dari + 1;
      const m = Math.min(
        4,
        bulanTertunggak(tglGadai(t), b.bulan_dari - 1, tanggalWib(b.tanggal_bayar)),
      );
      (umum.kMenurutM[m] ??= []).push(k);
      p.lag.push(lag);
      p.k.push(k);
      umum.lag.push(lag);
      umum.k.push(k);
      jamBayar[new Date(b.tanggal_bayar.getTime() + JAM_WIB).getUTCHours()]++;
      hariBayar[tanggalWib(b.tanggal_bayar).getUTCDay()]++;
      semuaBayar++;
      if (b.metode === 'transfer') transfer++;
    }
    // Lama gadai hanya dari gadai yang mulai ≥ 1 tahun sebelum potong (gadai muda yang lama belum
    // selesai, jadi contohnya condong pendek).
    const matang = t.tanggal_gadai < setahunLalu;
    if (t.tebus) {
      umum.ikutTebus.push(
        Math.max(0, bulanBerjalan(tglGadai(t), tanggalWib(t.tebus)) - terbayar(t, t.tebus)),
      );
      semuaTebus++;
      hariTebus[tanggalWib(t.tebus).getUTCDay()]++;
      if (t.metode_tebus === 'transfer') tebusTransfer++;
      if (matang) {
        const d = (t.tebus - t.tanggal_gadai) / HARI;
        p.durasi.push(d);
        umum.durasi.push(d);
      }
    }
    if (t.lelang) {
      const n = terbayar(t, t.lelang);
      umum.tundaLelang.push((tanggalWib(t.lelang) - jt(t, n + 4)) / HARI);
      umum.bulanSebelumMacet.push(n);
      if (t.hasil_lelang) umum.rasioLelang.push(t.hasil_lelang / t.pinjaman);
    }
  }
  const pTransfer = semuaBayar ? transfer / semuaBayar : 0.3;
  const pTebusTransfer = semuaTebus ? tebusTransfer / semuaTebus : 0.3;
  const JAM_KERJA = jamBayar.map((n, j) => [j, n]).filter(([, n]) => n > 0);
  /** Jam kerja berikutnya setelah instan w: hari yang sama bila masih ada jam buka, selain itu hari buka berikutnya. */
  const setelah = (w) => {
    const tgl = tanggalWib(w);
    if (tgl.getUTCDay() !== 0) {
      const sisa = JAM_KERJA.filter(([j]) => padaJamWib(tgl, j + 1) > w);
      if (sisa.length) {
        const j = pilihBobot(
          sisa.map((x) => x[0]),
          sisa.map((x) => x[1]),
        );
        const awalJam = Math.max(padaJamWib(tgl, j).getTime(), w.getTime() + 60_000);
        return new Date(awalJam + acak() * (padaJamWib(tgl, j + 1).getTime() - awalJam));
      }
    }
    return jamKerja(bukaBerikutnya(tambahHari(tgl, 1)));
  };
  const jamKerja = (tgl) =>
    padaJamWib(
      tgl,
      pilihBobot(
        JAM_KERJA.map((x) => x[0]),
        JAM_KERJA.map((x) => x[1]),
      ) + acak(),
    );
  /**
   * Peluang menerima tiap hari (0 = Minggu) sebanding pola hari historis; hari terbanyak = 1.
   * Tanggal mentah (jatuh tempo ± keterlambatan, atau tanggal gadai + lama gadai) tersebar rata
   * di semua hari, jadi menerimanya dengan peluang ini menghasilkan pola hari yang sama dengan
   * riwayat. Menggeser hari Minggu ke Senin justru membuat Senin dua kali lipat.
   */
  const peluangHari = (hitung) => {
    const maks = Math.max(...hitung);
    return hitung.map((n, h) => (h === 0 || !maks ? 0 : n / maks));
  };
  const terimaBayar = peluangHari(hariBayar);
  const terimaTebus = peluangHari(hariTebus);
  /** Ambil tanggal dari `buat` sampai harinya diterima pola; bila tidak, hari buka berikutnya. */
  const menurutPola = (buat, terima) => {
    let tgl;
    for (let coba = 0; coba < COBA_TANGGAL; coba++) {
      tgl = buat();
      if (acak() < terima[tgl.getUTCDay()]) return tgl;
    }
    return bukaBerikutnya(tgl);
  };

  // Peluang akhirnya dilelang menurut tunggakan pada potret akhir bulan yang nasibnya sudah diketahui.
  const nasib = [0, 1, 2, 3, 4].map(() => [0, 0]);
  const batasNasib = new Date(potong.getTime() - 300 * HARI);
  const awal = kerja.reduce((m, t) => (t.tanggal_gadai < m ? t.tanggal_gadai : m), potong);
  for (let d = tanggalWib(awal); ;) {
    d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)); // akhir bulan ini
    const D = akhirHariWib(d);
    if (D > batasNasib) break;
    for (const t of kerja) {
      if (!aktifPada(t, D) || (!t.tebus && !t.lelang)) continue;
      const n = Math.min(4, bulanTertunggak(tglGadai(t), terbayar(t, D), d));
      nasib[n][0]++;
      if (t.lelang) nasib[n][1]++;
    }
    d = tambahHari(d, 1);
  }
  const pLelang = nasib.map(([a, l]) => (a ? l / a : 0));
  const ambil = (milik, umumnya, minimal = 8) =>
    milik.length >= minimal && acak() < milik.length / (milik.length + 10)
      ? pilih(milik)
      : pilih(umumnya);

  // ---------- simulasi satu gadai dari instan `mulai` ----------
  const kejadian = [];
  function jalankan(t, mulai) {
    const p = P(t.anggota_id);
    let paid = terbayar(t, mulai);
    const n0 = Math.min(4, bulanTertunggak(tglGadai(t), paid, tanggalWib(mulai)));
    const umur = (mulai - t.tanggal_gadai) / HARI;
    const keLelang = acak() < pLelang[n0];
    let akhir;
    // Gadai yang berakhir lelang tetap membayar sampai bulan "macet" (dari riwayat gadai yang
    // dilelang), lalu berhenti; lelang = setelah 4 bulan tertunggak + jeda pengurus menandai.
    let macet;
    if (keLelang) {
      const calon = umum.bulanSebelumMacet.filter((m) => m >= paid);
      macet = n0 > 0 || !calon.length ? paid : pilih(calon);
      const tunda = Math.max(1, Math.round(pilih(umum.tundaLelang)));
      let tgl = tambahHari(jt(t, macet + 4), tunda);
      if (tgl <= tanggalWib(mulai))
        tgl = tambahHari(tanggalWib(mulai), 1 + Math.floor(acak() * 20));
      akhir = { jenis: 'lelang', waktu: jamKerja(bukaBerikutnya(tgl)) };
    } else {
      const milik = p.durasi.filter((d) => d > umur);
      const umumnya = umum.durasi.filter((d) => d > umur);
      const tgl = menurutPola(() => {
        const d =
          milik.length >= 3 && acak() < 0.6
            ? pilih(milik)
            : umumnya.length
              ? pilih(umumnya)
              : umur + 30 + acak() * 60;
        return tanggalWib(new Date(t.tanggal_gadai.getTime() + d * HARI));
      }, terimaTebus);
      let w = jamKerja(tgl);
      if (w <= mulai) w = setelah(mulai);
      akhir = { jenis: 'tebus', waktu: w };
      // Bunga bulan-bulan terakhir ikut dibayar saat tebus: pembayaran terpisah berhenti lebih awal.
      macet = Math.max(paid, bulanBerjalan(tglGadai(t), tanggalWib(w)) - pilih(umum.ikutTebus));
    }
    let waktu = mulai;
    while (paid < macet) {
      // Sudah telat X hari → keterlambatan diambil dari riwayat yang telatnya > X (bersyarat), supaya
      // gadai yang menunggak tidak melunasi serentak di hari pertama.
      const sudah = (tanggalWib(waktu) - jt(t, paid + 1)) / HARI;
      // Belum jatuh tempo (sudah < 0): keterlambatan diambil dari seluruh riwayat. Data historis
      // terpotong di `potong`, jadi pembayaran lebih awal untuk jatuh tempo minggu pertama tidak
      // pernah tercatat; yang tanggalnya jatuh sebelum `waktu` disebar ke 7 hari berikutnya,
      // bukan ditumpuk di hari buka pertama.
      const belumTempo = sudah < 0;
      const milik = belumTempo ? p.lag : p.lag.filter((l) => l > sudah);
      const umumnya = belumTempo ? umum.lag : umum.lag.filter((l) => l > sudah);
      // Jalur tebus tidak boleh mencapai batas lelang: bayar dalam 10 hari sebelum bulan ke-4
      // tertunggak. Bila rentang itu sudah lewat (tunggakan lama per potong), bayar dalam 2 minggu
      // ke depan; tanpa ini semuanya menumpuk di hari buka pertama setelah potong.
      const batas = jt(t, paid + 3);
      const besok = tambahHari(tanggalWib(waktu), 1);
      const tgl = menurutPola(() => {
        const lag =
          milik.length >= 5 && acak() < milik.length / (milik.length + 10)
            ? pilih(milik)
            : umumnya.length
              ? pilih(umumnya)
              : sudah + 1 + Math.floor(acak() * 10);
        let x = tambahHari(jt(t, paid + 1), lag);
        if (x < besok) x = tambahHari(besok, Math.floor(acak() * 7));
        if (keLelang || x <= batas) return x;
        const dari = new Date(Math.max(besok.getTime(), tambahHari(batas, -9).getTime()));
        const rentang = batas >= dari ? (batas - dari) / HARI + 1 : 14;
        return tambahHari(dari, Math.floor(acak() * rentang));
      }, terimaBayar);
      const m = Math.min(4, bulanTertunggak(tglGadai(t), paid, tgl));
      const k =
        m >= 2 && umum.kMenurutM[m]?.length
          ? Math.min(pilih(umum.kMenurutM[m]), m)
          : ambil(p.k, umum.k, 20);
      let w = jamKerja(tgl);
      if (w <= waktu) w = setelah(waktu);
      if (w >= akhir.waktu || w > AKHIR) break;
      const sampai = paid + (keLelang ? Math.min(k, macet - paid) : k);
      kejadian.push({ jenis: 'bayar', waktu: w, t, dari: paid + 1, sampai });
      paid = sampai;
      waktu = w;
    }
    if (akhir.waktu <= AKHIR) kejadian.push({ ...akhir, t });
  }

  for (const t of kerja) if (!t.tebus && !t.lelang) jalankan(t, potong);

  // ---------- gadai baru dan pengajuan yang gagal ----------
  // Laju = gadai 182 hari terakhir per hari buka; anggota dipilih menurut jumlah gadai 12 bulan.
  const enamBulan = new Date(potong.getTime() - 182 * HARI);
  const jumlahEnam = kerja.filter((t) => t.tanggal_gadai > enamBulan).length;
  const hariBukaEnam = Math.round((182 * 6) / 7);
  const laju = jumlahEnam / hariBukaEnam;
  const rataHari = hariGadai.slice(1).reduce((a, b) => a + b, 0) / 6;
  const calon = [...pola.entries()]
    .filter(([a]) => anggotaAktif.has(a))
    .map(([a, p]) => [a, p.gadai.filter((d) => d > setahunLalu).length])
    .filter(([, n]) => n > 0);
  const setahunPengajuan = pengajuan.filter(
    (p) => p.diajukan_pada > setahunLalu && p.diajukan_pada <= potong,
  );
  const gagal = (s) => setahunPengajuan.filter((p) => p.status === s).length;
  const rasioTolak = gagal('ditolak') / setahunPengajuan.length;
  const rasioBatal = gagal('dibatalkan') / setahunPengajuan.length;
  const rasioGagal = rasioTolak + rasioBatal;
  const pengajuanAnggota = new Map();
  for (const p of pengajuan) {
    if (p.diajukan_pada > potong) continue;
    if (!pengajuanAnggota.has(p.anggota_id)) pengajuanAnggota.set(p.anggota_id, []);
    pengajuanAnggota.get(p.anggota_id).push(p);
  }
  const menitTinjau = setahunPengajuan
    .map((p) => (p.ditinjau_pada - p.diajukan_pada) / 60_000)
    .filter((m) => m > 0 && m < 240);
  const pengajuanPerId = new Map(pengajuan.map((p) => [p.id, p]));
  const menitKeGadai = kerja
    .filter((t) => t.tanggal_gadai > setahunLalu)
    .map((t) => (t.tanggal_gadai - pengajuanPerId.get(t.pengajuan_id)?.ditinjau_pada) / 60_000)
    .filter((m) => m > 0 && m < 120);
  const terpakai = new Set();
  const baru = [];
  for (
    let h = tanggalWib(new Date(potong.getTime() + 1));
    h <= tanggalWib(AKHIR);
    h = tambahHari(h, 1)
  ) {
    const w = h.getUTCDay();
    if (w === 0) continue;
    const pagi = padaJamWib(h, 0);
    if (pagi <= potong) continue;
    const bobot = hariGadai[w] / rataHari;
    const n = poisson(laju * bobot);
    for (let i = 0; i < n; i++) {
      const a = pilihBobot(
        calon.map((c) => c[0]),
        calon.map((c) => c[1]),
      );
      const barang = P(a).barang.filter((t) => !terpakai.has(t.id));
      const contoh = barang.length
        ? pilih(barang)
        : pilih(P(a).barang.length ? P(a).barang : kerja.filter((t) => t.anggota_id === a));
      terpakai.add(contoh.id);
      const waktuGadai = jamKerja(h);
      const keGadai = menitKeGadai.length ? pilih(menitKeGadai) : 10;
      const tinjau = menitTinjau.length ? pilih(menitTinjau) : 25;
      const t = {
        id: null,
        kunci: `baru-${baru.length + 1}`,
        baru: true,
        anggota_id: a,
        tanggal_gadai: waktuGadai,
        pinjaman: contoh.pinjaman,
        bunga_persen: parameter.bunga_persen,
        contoh,
        bayar: [],
        tebus: null,
        lelang: null,
        ditinjau_pada: new Date(waktuGadai.getTime() - keGadai * 60_000),
        diajukan_pada: new Date(waktuGadai.getTime() - (keGadai + tinjau) * 60_000),
      };
      baru.push(t);
      P(a).gadai.push(waktuGadai);
      kejadian.push({ jenis: 'gadai', waktu: waktuGadai, t });
      jalankan(t, waktuGadai);
    }
    for (let i = 0; i < poisson(laju * bobot * (rasioGagal / (1 - rasioGagal))); i++) {
      const a = pilihBobot(
        calon.map((c) => c[0]),
        calon.map((c) => c[1]),
      );
      const daftar = pengajuanAnggota.get(a) ?? [];
      if (!daftar.length) continue;
      const diajukan = jamKerja(h);
      const tinjau = menitTinjau.length ? pilih(menitTinjau) : 25;
      kejadian.push({
        jenis: acak() < rasioTolak / rasioGagal ? 'ditolak' : 'dibatalkan',
        waktu: diajukan,
        anggota_id: a,
        contoh: pilih(daftar),
        diajukan_pada: diajukan,
        ditinjau_pada: new Date(diajukan.getTime() + tinjau * 60_000),
      });
    }
  }

  // ---------- simpan sampai G, bayar di muka untuk horizon, buang sisanya ----------
  kejadian.sort((a, b) => a.waktu - b.waktu);
  const bayarTerakhir = new Map();
  for (const e of kejadian)
    if (e.jenis === 'bayar' && e.waktu <= G) bayarTerakhir.set(e.t, e.waktu);
  const putus = new Set();
  const gadaiDibuang = new Set();
  const statistik = { dibayar_di_muka: 0, dibuang: 0 };
  const simpan = [];
  for (const e of kejadian) {
    if (e.waktu <= G) {
      simpan.push(e);
      continue;
    }
    if (e.jenis === 'gadai') gadaiDibuang.add(e.t);
    // Hanya bulan yang belum jatuh tempo per hari ini yang dibayar di muka; tunggakan yang sudah ada
    // dibiarkan (di dunia nyata ada yang melunasi dan ada yang baru menunggak, jumlahnya seimbang).
    const sudahLewat = e.jenis === 'bayar' && jt(e.t, e.dari) < hariIni;
    if (e.jenis !== 'bayar' || sudahLewat || gadaiDibuang.has(e.t) || putus.has(e.t)) {
      if (sudahLewat) putus.add(e.t);
      statistik.dibuang++;
      continue;
    }
    const min = Math.max(
      (bayarTerakhir.get(e.t) ?? e.t.tanggal_gadai).getTime() + JAM,
      G.getTime() - HARI_BAYAR_DI_MUKA * HARI,
      potong.getTime() + JAM,
    );
    let w = null;
    for (let coba = 0; coba < COBA_TANGGAL && !w; coba++) {
      const tgl = tanggalWib(new Date(min + acak() * (G.getTime() - min)));
      if (acak() >= terimaBayar[tgl.getUTCDay()]) continue;
      const calonW = jamKerja(tgl);
      if (calonW.getTime() > min && calonW <= G) w = calonW;
    }
    if (!w) {
      putus.add(e.t);
      statistik.dibuang++;
      continue;
    }
    simpan.push({ ...e, waktu: w, di_muka: true });
    bayarTerakhir.set(e.t, w);
    statistik.dibayar_di_muka++;
  }
  simpan.sort((a, b) => a.waktu - b.waktu);

  // ---------- terapkan & lengkapi nilai yang disimpan ----------
  const semua = [...kerja, ...baru.filter((t) => !gadaiDibuang.has(t))];
  for (const e of simpan) {
    if (e.jenis === 'bayar') {
      e.metode = acak() < pTransfer ? 'transfer' : 'tunai';
      e.nominal = (e.sampai - e.dari + 1) * bungaBulanan(e.t.pinjaman, e.t.bunga_persen);
      e.t.bayar.push({
        tanggal_bayar: e.waktu,
        bulan_dari: e.dari,
        bulan_sampai: e.sampai,
        metode: e.metode,
        sintetis: true,
      });
    } else if (e.jenis === 'tebus') {
      const { biaya } = biayaTebus({
        pinjaman: e.t.pinjaman,
        bungaPersen: e.t.bunga_persen,
        tanggalGadai: tglGadai(e.t),
        hari: tanggalWib(e.waktu),
        bulanTerbayar: terbayar(e.t, e.waktu),
      });
      e.metode = acak() < pTebusTransfer ? 'transfer' : 'tunai';
      e.pokok = e.t.pinjaman;
      e.bunga = biaya - e.t.pinjaman;
      e.t.tebus = e.waktu;
    } else if (e.jenis === 'lelang') {
      const rasio = umum.rasioLelang.length ? pilih(umum.rasioLelang) : 1.2;
      e.hasil = Math.max(10_000, Math.round((e.t.pinjaman * rasio) / 10_000) * 10_000);
      e.bulan_tertunggak = bulanTertunggak(
        tglGadai(e.t),
        terbayar(e.t, e.waktu),
        tanggalWib(e.waktu),
      );
      e.t.lelang = e.waktu;
    }
  }
  return { kejadian: simpan, transaksi: semua, G, statistik, laju, pLelang };
}

/**
 * Rentang wajar dari riwayat: potret tanggal 10 dan akhir bulan, `bulan` bulan terakhir sebelum potong.
 * @returns {Record<string, [number, number]>} min–maks tiap ukuran
 */
export function rentangNormal(transaksi, potong, parameter, bulan = 5) {
  const kerja = salinSampai(transaksi, potong);
  const titik = [];
  const p = tanggalWib(potong);
  for (let i = bulan - 1; i >= 0; i--) {
    const y = p.getUTCFullYear();
    const m = p.getUTCMonth() - i;
    titik.push(new Date(Date.UTC(y, m, 10)), new Date(Date.UTC(y, m + 1, 0)));
  }
  const hasil = titik.map((d) => potret(kerja, akhirHariWib(d), parameter));
  return Object.fromEntries(
    Object.keys(hasil[0]).map((k) => [
      k,
      [Math.min(...hasil.map((h) => h[k])), Math.max(...hasil.map((h) => h[k]))],
    ]),
  );
}

/**
 * Rata-rata transaksi loket (gadai baru, bayar bunga, tebus) per hari buka menurut hari,
 * seperti grafik "Rata-rata Transaksi per Hari Loket Buka" di dasbor analitik.
 * @returns {number[]} indeks 0 = Minggu … 6 = Sabtu (satu desimal; 0 bila tidak pernah buka)
 */
export function polaHari(transaksi, dari, sampai) {
  const jumlah = new Array(7).fill(0);
  const buka = new Map();
  const catat = (d) => {
    if (!d || d <= dari || d > sampai) return;
    const tgl = tanggalWib(d);
    jumlah[tgl.getUTCDay()]++;
    buka.set(tgl.getTime(), tgl.getUTCDay());
  };
  for (const t of transaksi) {
    catat(t.tanggal_gadai);
    catat(t.tebus);
    for (const b of t.bayar) catat(b.tanggal_bayar);
  }
  const hari = new Array(7).fill(0);
  for (const h of buka.values()) hari[h]++;
  return jumlah.map((n, h) => (hari[h] ? +(n / hari[h]).toFixed(1) : 0));
}

/** Kegiatan per bulan (WIB) dari `dari` sampai akhir: gadai, bayar, bunga, tebus, lelang. */
export function kegiatanBulanan(transaksi, dari) {
  const kunci = (d) => tanggalWib(d).toISOString().slice(0, 7);
  const hasil = {};
  const catat = (d, f, v = 1) => {
    if (d < dari) return;
    const k = kunci(d);
    hasil[k] ??= { gadai: 0, bayar: 0, bunga: 0, tebus: 0, lelang: 0 };
    hasil[k][f] += v;
  };
  for (const t of transaksi) {
    catat(t.tanggal_gadai, 'gadai');
    if (t.tebus) catat(t.tebus, 'tebus');
    if (t.lelang) catat(t.lelang, 'lelang');
    for (const b of t.bayar) {
      catat(b.tanggal_bayar, 'bayar');
      catat(
        b.tanggal_bayar,
        'bunga',
        (b.bulan_sampai - b.bulan_dari + 1) * bungaBulanan(t.pinjaman, t.bunga_persen),
      );
    }
  }
  return Object.fromEntries(Object.entries(hasil).sort());
}
