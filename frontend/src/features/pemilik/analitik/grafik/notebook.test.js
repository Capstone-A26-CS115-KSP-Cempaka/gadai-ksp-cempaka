// Tes judul, keterangan, dan sorotan grafik yang meniru explanatory-analysis.ipynb.
// Angka contoh = keluaran notebook (Mei–Okt 2026), jadi teks harus persis sama. Jalankan: npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bulanPuncak,
  keterangan,
  labelSumbuBulan,
  skalaLabel,
  teksPuncak,
  warnaTunggakan,
} from './notebook.js';

const periode = (dari, sampai, sementara = false) => ({
  dari,
  sampai,
  batas: `${sampai}-31T23:59:59+07:00`,
  sementara,
});

test('puncak tunggakan: bulan tertinggi dan tetangga yang lebih tinggi bila di atas rata-rata', () => {
  const b = (bulan, persen) => ({ bulan, persen });
  const notebook = [
    b('2026-05', 12.99),
    b('2026-06', 13.7),
    b('2026-07', 17.11),
    b('2026-08', 17.36),
    b('2026-09', 14.63),
    b('2026-10', 12.18),
  ];
  assert.deepEqual(bulanPuncak(notebook), ['2026-07', '2026-08']);
  assert.equal(teksPuncak(['2026-07', '2026-08']), 'Puncak Juli–Agustus');
  // Tetangga di bawah rata-rata: hanya satu bulan.
  assert.deepEqual(bulanPuncak([b('2026-01', 10), b('2026-02', 20), b('2026-03', 10)]), [
    '2026-02',
  ]);
  assert.equal(teksPuncak(['2026-02']), 'Puncak Februari');
  // Satu bulan atau semua sama: tidak ada puncak.
  assert.deepEqual(bulanPuncak([b('2026-10', 12)]), []);
  assert.deepEqual(bulanPuncak([b('2026-09', 12), b('2026-10', 12)]), []);
});

test('sumbu bulan: tahun di bawah bulan pertama dan Januari', () => {
  assert.deepEqual(labelSumbuBulan('2025-11', 0), { bulan: 'Nov', tahun: '2025' });
  assert.deepEqual(labelSumbuBulan('2025-12', 1), { bulan: 'Des', tahun: null });
  assert.deepEqual(labelSumbuBulan('2026-01', 2), { bulan: 'Jan', tahun: '2026' });
});

test('warna tunggakan per jenis: tiga teratas merah, terendah hijau, sisanya netral', () => {
  const nilai = [25.69, 24.68, 23.26, 17.23, 15.41, 15.34, 15.21, 14.52, 11.7, 6.01];
  const w = nilai.map((v, i) => warnaTunggakan(i, v, nilai.length, 14.7));
  assert.deepEqual(w, [
    'merah',
    'merah',
    'merah',
    'netral',
    'netral',
    'netral',
    'netral',
    'netral',
    'netral',
    'hijau',
  ]);
  // Teratas yang tidak di atas rata-rata tidak merah.
  assert.equal(warnaTunggakan(0, 10, 3, 12), 'netral');
});

test('keterangan singkat di bawah judul kartu', () => {
  const okt = periode('2026-10', '2026-10');
  assert.equal(
    keterangan.tunggakan({ rata_rata_persen: 14.7, per_bulan: new Array(6) }),
    'Rata-rata 6 akhir bulan: 14,7%',
  );
  assert.equal(
    keterangan.tunggakan({ rata_rata_persen: 12.18, per_bulan: [{}], periode: okt }),
    'Per 31 Okt 2026: 12,2%',
  );

  assert.equal(
    keterangan.transaksiHarian({ tersibuk: 'Senin', tersepi: 'Jumat' }),
    'Senin paling ramai, Jumat paling sepi',
  );

  const bunga = {
    periode: periode('2025-11', '2026-10'),
    tertinggi: { bulan: '2026-04', total: 45870000 },
    terendah: { bulan: '2026-07', total: 35178200 },
    rata_rata: 39140000,
  };
  assert.equal(keterangan.pendapatanBunga(bunga), 'Rata-rata Rp39,1 jt per bulan');
  assert.equal(
    keterangan.pendapatanBunga({ ...bunga, periode: periode('2026-07', '2026-12', true) }),
    'Rata-rata Rp39,1 jt per bulan · *Des belum lengkap',
  );

  assert.equal(
    keterangan.jenisBarang({ total_gadai_aktif: 616, periode: okt }),
    '616 gadai aktif per 31 Okt 2026',
  );
  assert.equal(
    keterangan.penyelesaian({ selesai: 706, persen_dilelang: 8.36 }),
    '706 gadai selesai, 8,4% dilelang',
  );
  assert.equal(keterangan.rfm({ anggota: 361 }), '361 anggota yang pernah gadai');
  assert.equal(keterangan.binning({ periode: okt }), 'Semua gadai sampai 31 Okt 2026');
  assert.equal(keterangan.wilayah({ minimal_anggota: 10 }), 'Kecamatan dengan minimal 10 anggota');
});

test('skala sumbu menyisakan ruang label seperti notebook', () => {
  const atas = (maks, langkah, ruang) => skalaLabel(maks, langkah, ruang).atas;
  assert.equal(atas(34.24, 4, 0.12), 40); // transaksi per hari: 0–40
  assert.equal(atas(45.87, 5, 0.12), 60); // pendapatan bunga: label "tertinggi" butuh ruang
  assert.equal(atas(17.36, 4, 0.25), 25); // tunggakan per akhir bulan + teks "Puncak"
  assert.equal(atas(20, 5, 0.12), 25); // dilelang per besar pinjaman: 0–25%
  assert.equal(atas(43.91, 5, 0.08), 50); // RFM: 0–50%
  assert.equal(atas(113, 6, 0.2), 140); // barang tersimpan: ruang untuk "113 (18,3%)"
  assert.deepEqual(skalaLabel(20, 5, 0.12).ticks, [0, 5, 10, 15, 20, 25]);
  assert.equal(atas(0, 4, 0.12) > 0, true);
});
