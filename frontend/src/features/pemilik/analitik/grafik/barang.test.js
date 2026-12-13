// Tes penyusunan baris kartu barang (isi gudang vs barang masuk). Jalankan: npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barisBarang } from './barang.js';

const jenis = (nama, n, persen, pinjaman, teratas) => ({
  jenis_barang: nama,
  gadai_aktif: n,
  gadai_baru: n,
  persen,
  pinjaman,
  teratas,
});
const DATA = [
  jenis('Motor', 40, 40, 400, true),
  jenis('TV', 20, 20, 200, true),
  jenis('Laptop', 15, 15, 150, true),
  jenis('Kulkas', 10, 10, 100, true),
  jenis('Sepeda', 8, 8, 80, true),
  jenis('Kompor Gas', 4, 4, 40, false),
  jenis('Rice Cooker', 3, 3, 30, false),
];

test('barang masuk: semua jenis, tanpa Lainnya', () => {
  const b = barisBarang(DATA, 'masuk');
  assert.deepEqual(
    b.map((x) => x.nama),
    ['Motor', 'TV', 'Laptop', 'Kulkas', 'Sepeda', 'Kompor Gas', 'Rice Cooker'],
  );
  assert.equal(
    b.some((x) => x.lainnya),
    false,
  );
  assert.deepEqual([b[6].nilai, b[6].persen, b[6].i], [3, 3, 6]);
});

test('isi gudang: juga semua jenis, tanpa Lainnya', () => {
  const b = barisBarang(DATA, 'aktif');
  assert.deepEqual(
    b.map((x) => x.nama),
    ['Motor', 'TV', 'Laptop', 'Kulkas', 'Sepeda', 'Kompor Gas', 'Rice Cooker'],
  );
  assert.equal(
    b.some((x) => x.lainnya),
    false,
  );
  assert.deepEqual([b[6].nilai, b[6].persen, b[6].pinjaman, b[6].i], [3, 3, 30, 6]);
});

test('tanpa data', () => {
  assert.deepEqual(barisBarang([], 'masuk'), []);
  assert.deepEqual(barisBarang([], 'aktif'), []);
});
