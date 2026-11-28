// Tes isi tooltip grafik analitik. Jalankan: npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detailTunggakan, isiTooltip } from './tooltip.js';
import { persen, rupiah } from '../format.js';

const seri = [
  { kunci: 'transaksi', judul: '% transaksi', format: (v) => persen(v, 2) },
  { kunci: 'pinjaman', judul: '% total pinjaman', format: (v) => persen(v, 2) },
];

test('isiTooltip memakai angka persis dari data', () => {
  assert.deepEqual(isiTooltip({ transaksi: 34.82, pinjaman: 6.6 }, seri), [
    { judul: '% transaksi', teks: '34,82%' },
    { judul: '% total pinjaman', teks: '6,60%' },
  ]);
});

test('nilai kosong tampil "-"', () => {
  assert.deepEqual(isiTooltip({ transaksi: null }, seri), [
    { judul: '% transaksi', teks: '-' },
    { judul: '% total pinjaman', teks: '-' },
  ]);
});

test('rupiah penuh', () => {
  assert.equal(rupiah(45_870_000), 'Rp45.870.000');
  assert.equal(rupiah(null), '-');
});

test('detail tunggakan: satu akhir bulan = jumlah apa adanya', () => {
  assert.equal(detailTunggakan({ menunggak: 37, gadai_aktif: 144 }, 1), '37 dari 144 gadai aktif');
});

test('detail tunggakan: beberapa akhir bulan = rata-rata per akhir bulan, bukan jumlah', () => {
  // 6 akhir bulan: 54 dari 678 "gadai-bulan" → rata-rata 9,0 dari 113,0 per akhir bulan
  assert.equal(
    detailTunggakan({ menunggak: 54, gadai_aktif: 678 }, 6),
    'Rata-rata 9,0 dari 113,0 gadai aktif per akhir bulan (6 akhir bulan)',
  );
  assert.equal(
    detailTunggakan({ menunggak: 1800, gadai_aktif: 7200 }, 1),
    '1.800 dari 7.200 gadai aktif',
  );
});
