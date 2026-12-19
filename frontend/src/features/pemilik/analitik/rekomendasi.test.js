// Tes kondisi rekomendasi tiap grafik. Jalankan: npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CEK_UMUM, rekomendasi } from './rekomendasi.js';

// ---------- Tunggakan Gadai Aktif ----------

const jenis = (nama, p, gadai = 100) => ({
  jenis_barang: nama,
  persen: p,
  gadai_aktif: gadai,
  menunggak: Math.round((p * gadai) / 100),
});
const bulan = (...persen) =>
  persen.map((p, i) => ({ bulan: `2026-0${i + 1}`, persen: p, menunggak: p ? 5 : 0 }));
const tunggakan = (over) => ({
  rata_rata_persen: 15,
  per_bulan: bulan(15, 15, 15, 15, 15, 15),
  per_jenis: [
    jenis('Kipas Angin / AC', 30),
    jenis('Motor', 14),
    jenis('Laptop', 10),
    jenis('TV', 8),
    jenis('Perhiasan Emas', 5),
  ],
  ...over,
});
const tg = (d, p) => rekomendasi('tunggakan', d, p);

test('tunggakan A: satu jenis ≥ 1,5 × rata-rata, pembuka data + artinya', () => {
  const r = tg(tunggakan());
  assert.equal(r.kondisi, 'A');
  assert.equal(
    r.pembuka,
    'Dalam 6 bulan terakhir, 30 dari 100 gadai Kipas Angin / AC telat bayar (30%), sedangkan rata-rata semua barang 15%. Jadi Kipas Angin / AC sekitar 2 kali lebih sering telat dibanding barang lain.',
  );
  assert.equal(r.poin.length, 3);
  assert.match(r.poin[0].isi, /^Nyalakan dulu unitnya/);
  // Jaminan alternatif: 3 terendah, tanpa jenis yang dibahas.
  assert.match(r.poin[2].isi, /perhiasan emas, TV, atau laptop/);
  assert.equal(r.ringkas, 'Lebih teliti saat menerima Kipas Angin / AC');
});

test('tunggakan A: jenis baru memakai kalimat umum; gadai sedikit tidak dianggap menonjol', () => {
  const baru = tg(tunggakan({ per_jenis: [jenis('Blender', 40), jenis('TV', 5)] }));
  assert.ok(baru.poin[0].isi.startsWith(CEK_UMUM));
  const sedikit = tg(tunggakan({ per_jenis: [jenis('Blender', 40, 5), jenis('TV', 5)] }));
  assert.notEqual(sedikit.kondisi, 'A');
});

const perBulan = { tampilan: 'bulan' };

test('tunggakan B: naik dua bulan berturut-turut dan bulan terakhir di atas rata-rata', () => {
  const d = tunggakan({ per_jenis: [jenis('TV', 18)], per_bulan: bulan(12, 13, 14, 16, 20) });
  const r = tg(d, perBulan);
  assert.equal(r.kondisi, 'B');
  assert.match(r.pembuka, /naik dua bulan berturut-turut: 14% pada .+, lalu 20% pada/);
  assert.equal(r.poin.length, 2);
});

test('tunggakan: per jenis hanya membaca jenis, per bulan hanya membaca bulan', () => {
  const d = tunggakan({ per_bulan: bulan(12, 13, 14, 16, 20) });
  assert.equal(tg(d).kondisi, 'A');
  assert.equal(tg(d, perBulan).kondisi, 'B');
  const datar = tg(tunggakan({ per_jenis: [jenis('TV', 15)] }));
  assert.match(datar.pembuka, /Tidak ada jenis barang yang jauh lebih sering telat/);
});

test('tunggakan D: bulan terakhir di bawah rata-rata', () => {
  const d = tunggakan({ per_jenis: [jenis('TV', 18)], per_bulan: bulan(18, 17, 16, 12) });
  const r = tg(d, perBulan);
  assert.equal(r.kondisi, 'D');
  assert.match(r.pembuka, /^Gadai yang telat turun menjadi 12%/);
  assert.equal(r.poin.length, 1);
});

test('tunggakan: selisih kecil disebut hampir sama, bukan di atas/di bawah', () => {
  const d = tunggakan({ per_jenis: [jenis('Motor', 15.4)], per_bulan: bulan(15, 14.6) });
  assert.match(tg(d, { tampilan: 'jenis', filter: 'Motor' }).pembuka, /hampir sama/);
  assert.match(tg(d, { tampilan: 'bulan', filter: '2026-02' }).pembuka, /hampir sama dengan/);
});

test('tunggakan periode 1 dan 2 bulan: tidak error, satu bulan tanpa perbandingan', () => {
  const satu = tunggakan({ per_jenis: [jenis('TV', 18)], per_bulan: bulan(20) });
  const r = tg(satu, perBulan);
  assert.equal(r.kondisi, 'C');
  assert.doesNotMatch(r.pembuka, /rata-rata/);
  assert.equal(tg({ ...satu, per_bulan: bulan(20, 10) }, perBulan).kondisi, 'D');
});

test('tunggakan E: belum ada yang telat', () => {
  const r = tg(tunggakan({ rata_rata_persen: 0 }));
  assert.equal(r.kondisi, 'E');
  assert.deepEqual(r.poin, []);
  assert.equal(r.ringkas, 'Belum ada gadai yang telat bayar.');
});

test('tunggakan dengan filter jenis/bulan: rekomendasi khusus batang itu', () => {
  const d = tunggakan();
  assert.equal(tg(d, { tampilan: 'jenis', filter: 'Kipas Angin / AC' }).kondisi, 'A');
  assert.equal(tg(d, { tampilan: 'jenis', filter: 'Perhiasan Emas' }).kondisi, 'D');
  assert.equal(tg(tunggakan({ per_jenis: [jenis('TV', 20)] }), { filter: 'TV' }).kondisi, 'B');
  assert.equal(tg(d, { tampilan: 'jenis', filter: 'Kulkas' }).kondisi, 'E');
  const b = tg(tunggakan({ per_bulan: bulan(10, 20) }), { tampilan: 'bulan', filter: '2026-02' });
  assert.equal(b.kondisi, 'B');
  assert.match(
    b.pembuka,
    /^Pada Feb 2026, 20% gadai telat bayar, di atas rata-rata 2 bulan terakhir \(15%\)/,
  );
});

test('grafik tanpa aturan → null', () => {
  assert.equal(rekomendasi('tidak-ada', {}), null);
});

// ---------- 8 grafik lain ----------

const kondisi = (bagian, d, p) => rekomendasi(bagian, d, p)?.kondisi;
const PERIODE = { dari: '2026-07', sampai: '2026-12', batas: '2026-12-31', sementara: false };

test('transaksi harian: A tidak merata, B merata, filter hari, E kosong', () => {
  const hari = (a, b) => ({
    per_hari: [
      { hari: 'Senin', total: a },
      { hari: 'Jumat', total: b },
    ],
    tersibuk: 'Senin',
    tersepi: 'Jumat',
  });
  const a = rekomendasi('transaksi-harian', hari(35, 20));
  assert.equal(a.kondisi, 'A');
  assert.match(a.ringkas, /Tambah petugas loket di hari Senin/);
  assert.match(a.pembuka, /paling ramai di hari Senin, rata-rata 35 transaksi/);
  assert.equal(kondisi('transaksi-harian', hari(22, 20)), 'B');
  assert.equal(kondisi('transaksi-harian', hari(35, 20), { filter: 'Jumat' }), 'B');
  assert.equal(kondisi('transaksi-harian', hari(0, 0)), 'E');
});

test('pendapatan bunga: A turun, B bergantung tebus, D di atas rata-rata, bulan berjalan', () => {
  const pb = (totals, porsi = 80, sementara = false) => ({
    periode: { ...PERIODE, sementara },
    total: totals.reduce((a, b) => a + b, 0),
    rata_rata: 40e6,
    porsi_bayar_bunga_persen: porsi,
    per_bulan: totals.map((t, i) => ({ bulan: `2026-0${i + 1}`, total: t })),
  });
  const a = rekomendasi('pendapatan-bunga', pb([45e6, 35e6]));
  assert.equal(a.kondisi, 'A');
  assert.match(a.pembuka, /turun 22% dari/);
  assert.equal(rekomendasi('pendapatan-bunga', pb([45e6, 35e6], 40)).poin.length, 4);
  assert.equal(kondisi('pendapatan-bunga', pb([45e6, 50e6], 40)), 'B');
  assert.equal(kondisi('pendapatan-bunga', pb([45e6, 50e6])), 'D');
  // Bulan berjalan tidak dibandingkan: yang dinilai bulan lengkap sebelumnya.
  // Hanya satu bulan lengkap: tanpa perbandingan.
  assert.equal(kondisi('pendapatan-bunga', pb([50e6, 10e6], 80, true)), 'C');
  assert.equal(kondisi('pendapatan-bunga', pb([50e6, 10e6], 80, true), { filter: '2026-02' }), 'E');
  assert.equal(kondisi('pendapatan-bunga', pb([0])), 'E');
});

test('barang tersimpan: A satu jenis ≥ 20%, B lainnya, tanpa poin lemari', () => {
  const jb = (p) => ({
    total_gadai_aktif: 100,
    per_jenis: [
      { jenis_barang: 'Motor', persen: p, gadai_aktif: p, pinjaman: 1e8 },
      { jenis_barang: 'TV', persen: 15, gadai_aktif: 15, pinjaman: 1e7 },
      { jenis_barang: 'Sepeda', persen: 10, gadai_aktif: 10, pinjaman: 1e7 },
    ],
  });
  const a = rekomendasi('jenis-barang', jb(25));
  assert.equal(a.kondisi, 'A');
  assert.match(a.poin[1].isi, /^Panaskan mesin/);
  assert.match(a.poin[0].judul, /area parkir khusus untuk motor/);
  assert.equal(kondisi('jenis-barang', jb(18)), 'B');
  assert.ok(!JSON.stringify(rekomendasi('jenis-barang', jb(25))).includes('lemari'));
  assert.equal(kondisi('jenis-barang', { total_gadai_aktif: 0, per_jenis: [] }), 'E');
});

test('penyelesaian: A per jenis, B per pinjaman besar, D merata, minimal 20 gadai', () => {
  const ps = (pj, pk, selesaiJ = 30) => ({
    periode: PERIODE,
    selesai: 300,
    dilelang: 30,
    persen_dilelang: 10,
    per_jenis: [
      { jenis_barang: 'Kipas Angin / AC', selesai: selesaiJ, dilelang: 5, persen_dilelang: pj },
      { jenis_barang: 'TV', selesai: 50, dilelang: 3, persen_dilelang: 6 },
    ],
    per_kelompok: [
      { kelompok: '≤ 1 juta', selesai: 100, dilelang: 10, persen_dilelang: 10 },
      { kelompok: '> 10 juta', selesai: 25, dilelang: 3, persen_dilelang: pk },
    ],
  });
  const a = rekomendasi('penyelesaian', ps(17, 8));
  assert.equal(a.kondisi, 'A');
  assert.match(a.poin[1].judul, /pemilik gadai aktif kipas angin \/ AC sebelum batas lelang/);
  const pinjaman = { tampilan: 'pinjaman' };
  // Tiap tampilan hanya membaca datanya sendiri.
  assert.equal(kondisi('penyelesaian', ps(12, 25)), 'D');
  assert.equal(kondisi('penyelesaian', ps(12, 25), pinjaman), 'B');
  assert.equal(kondisi('penyelesaian', ps(17, 25)), 'A');
  assert.equal(kondisi('penyelesaian', ps(17, 25), pinjaman), 'B');
  assert.equal(kondisi('penyelesaian', ps(17, 8), pinjaman), 'D');
  assert.equal(kondisi('penyelesaian', ps(17, 8, 10)), 'D');
  assert.equal(
    kondisi('penyelesaian', ps(17, 25), { tampilan: 'pinjaman', filter: '> 10 juta' }),
    'B',
  );
  assert.equal(kondisi('penyelesaian', ps(17, 25), { tampilan: 'jenis', filter: 'TV' }), 'D');
});

test('kelompok pinjaman: A uang terpusat, B merata', () => {
  const bn = (pt, pp) => ({
    kelompok: [
      {
        kelompok: '≤ 1 juta',
        transaksi: 50,
        persen_transaksi: 100 - pt,
        persen_pinjaman: 100 - pp,
      },
      { kelompok: '5–10 juta', transaksi: 10, persen_transaksi: pt, persen_pinjaman: pp },
    ],
  });
  assert.equal(kondisi('binning', bn(16, 43)), 'A');
  assert.equal(kondisi('binning', bn(30, 45)), 'B');
  assert.equal(kondisi('binning', bn(16, 43), { filter: '≤ 1 juta' }), 'B');
});

test('lama tunggakan: A > 60 hari ≥ 30%, B 1–30 hari ≥ 50%, C lainnya', () => {
  const lt = (a, b, c) => ({
    periode: PERIODE,
    total_menunggak: a + b + c,
    lama_telat: [
      { kelompok: '1–30 hari', gadai: a },
      { kelompok: '31–60 hari', gadai: b },
      { kelompok: '> 60 hari', gadai: c },
    ],
  });
  assert.equal(kondisi('lama-tunggakan', lt(30, 30, 40)), 'A');
  assert.equal(kondisi('lama-tunggakan', lt(60, 20, 20)), 'B');
  assert.equal(kondisi('lama-tunggakan', lt(40, 40, 20)), 'C');
  assert.equal(kondisi('lama-tunggakan', lt(0, 0, 0)), 'E');
  assert.equal(kondisi('lama-tunggakan', lt(40, 40, 20), { filter: '> 60 hari' }), 'A');
});

test('rfm: A ada Pasif Bernilai Tinggi, poin khusus per segmen', () => {
  const seg = (pasif) => ({
    anggota: 100,
    segmen: [
      { segmen: 'Aktif Bernilai Tinggi', anggota: 30, persen_anggota: 30, persen_pinjaman: 50 },
      {
        segmen: 'Pasif Bernilai Tinggi',
        anggota: pasif,
        persen_anggota: pasif,
        persen_pinjaman: 25,
      },
      { segmen: 'Aktif Bernilai Rendah', anggota: 20, persen_anggota: 20, persen_pinjaman: 10 },
    ],
  });
  assert.equal(rekomendasi('rfm', seg(20)).poin.length, 3);
  assert.equal(kondisi('rfm', seg(0)), 'B');
  assert.match(
    rekomendasi('rfm', seg(20), { filter: 'Aktif Bernilai Rendah' }).ringkas,
    /barang lain/,
  );
});

test('kecamatan: A menunggak, B lelang, C keduanya, D merata; kecamatan < 20 gadai diabaikan', () => {
  const kec = (nama, aktif, pm, selesai, pl) => ({
    kecamatan: nama,
    gadai_aktif: aktif,
    persen_menunggak: pm,
    selesai,
    persen_dilelang: pl,
  });
  const w = (...k) => ({ rata_menunggak_persen: 14, rata_dilelang_persen: 7, kecamatan: k });
  assert.equal(kondisi('wilayah', w(kec('Gemarang', 35, 23, 300, 3))), 'A');
  assert.equal(kondisi('wilayah', w(kec('Saradan', 35, 12, 300, 11))), 'B');
  assert.equal(kondisi('wilayah', w(kec('Kare', 35, 23, 300, 11))), 'C');
  assert.equal(kondisi('wilayah', w(kec('Balerejo', 12, 33, 300, 4))), 'D');
  assert.equal(kondisi('wilayah', w(kec('Mejayan', 268, 12, 2461, 7))), 'D');
});
