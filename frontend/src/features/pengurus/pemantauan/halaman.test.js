// Tes pagination daftar prioritas Pemantauan. Jalankan: npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { halamanDariUrl, jumlahHalaman, nomorHalaman, teksRentang } from './halaman.js';

test('jumlah halaman: 20 per halaman, minimal 1', () => {
  assert.equal(jumlahHalaman(0), 1);
  assert.equal(jumlahHalaman(20), 1);
  assert.equal(jumlahHalaman(21), 2);
  assert.equal(jumlahHalaman(493), 25);
});

test('halaman dari URL dibatasi 1..total', () => {
  assert.equal(halamanDariUrl(null, 25), 1);
  assert.equal(halamanDariUrl('abc', 25), 1);
  assert.equal(halamanDariUrl('0', 25), 1);
  assert.equal(halamanDariUrl('-3', 25), 1);
  assert.equal(halamanDariUrl('7', 25), 7);
  // daftar menyusut (mis. setelah gadai ditandai dilelang) → halaman terakhir
  assert.equal(halamanDariUrl('30', 25), 25);
});

test('nomor halaman: maks 7 tempat dengan "…"', () => {
  assert.deepEqual(nomorHalaman(1, 1), [1]);
  assert.deepEqual(nomorHalaman(3, 7), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(nomorHalaman(1, 25), [1, 2, 3, 4, 5, '…', 25]);
  assert.deepEqual(nomorHalaman(4, 25), [1, 2, 3, 4, 5, '…', 25]);
  assert.deepEqual(nomorHalaman(5, 25), [1, '…', 4, 5, 6, '…', 25]);
  assert.deepEqual(nomorHalaman(22, 25), [1, '…', 21, 22, 23, 24, 25]);
  assert.deepEqual(nomorHalaman(25, 25), [1, '…', 21, 22, 23, 24, 25]);
  for (let h = 1; h <= 25; h++) assert.ok(nomorHalaman(h, 25).includes(h));
});

test('teks rentang baris', () => {
  assert.equal(teksRentang(1, 493), 'Menampilkan 1–20 dari 493 gadai');
  assert.equal(teksRentang(25, 493), 'Menampilkan 481–493 dari 493 gadai');
  assert.equal(teksRentang(1, 7), 'Menampilkan 1–7 dari 7 gadai');
  assert.equal(teksRentang(1, 0), 'Tidak ada gadai');
});

test('daftar anggota per segmen: 10 per halaman', () => {
  assert.equal(jumlahHalaman(73, 10), 8);
  assert.equal(jumlahHalaman(0, 10), 1);
  assert.equal(teksRentang(2, 73, 'anggota', 10), 'Menampilkan 11–20 dari 73 anggota');
  assert.equal(teksRentang(8, 73, 'anggota', 10), 'Menampilkan 71–73 dari 73 anggota');
  assert.equal(teksRentang(1, 0, 'anggota', 10), 'Tidak ada anggota');
});
