// Tes paginasi daftar anggota (Pengajuan Saya, Gadai Saya, Notifikasi). Jalankan: npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { potongHalaman } from './halaman.js';

const angka = (n) => Array.from({ length: n }, (_, i) => i + 1);

test('halaman pertama dan terakhir berisi potongan yang benar', () => {
  assert.deepEqual(potongHalaman(angka(13), 1, 10), { isi: angka(10), halaman: 1, jumlah: 2 });
  assert.deepEqual(potongHalaman(angka(13), 2, 10), { isi: [11, 12, 13], halaman: 2, jumlah: 2 });
});

test('daftar kosong tetap 1 halaman', () => {
  assert.deepEqual(potongHalaman([], 1, 10), { isi: [], halaman: 1, jumlah: 1 });
});

test('halaman di luar jangkauan dijepit ke halaman terakhir atau pertama', () => {
  assert.equal(potongHalaman(angka(13), 5, 10).halaman, 2);
  assert.equal(potongHalaman(angka(13), 0, 10).halaman, 1);
});
