// Tes hitungan tampilan Pembayaran & Tebus. Jalankan: npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jatuhTempoSetelah, namaCocok, tambahBulan, teksTempo } from './hitung.js';

test('tambahBulan: 31 Jan → 28 Feb, lalu 31 Mar (BR-03)', () => {
  assert.equal(tambahBulan('2027-01-31', 1), '2027-02-28');
  assert.equal(tambahBulan('2027-01-31', 2), '2027-03-31');
  assert.equal(tambahBulan('2026-11-10', 2), '2027-01-10');
});

test('jatuh tempo baru setelah bayar bulan 1 = gadai + 2 bulan', () => {
  assert.equal(jatuhTempoSetelah('2026-10-02', 1), '2026-12-02');
});

test('teksTempo: lewat, hari ini, sisa hari, batas tebus', () => {
  assert.deepEqual(teksTempo({ sisa_hari: -1, sisa_hari_lelang: null }), ['lewat 1 hari', 'merah']);
  assert.deepEqual(teksTempo({ sisa_hari: 0, sisa_hari_lelang: null }), ['hari ini', 'merah']);
  assert.deepEqual(teksTempo({ sisa_hari: 2, sisa_hari_lelang: null }), ['2 hari lagi', 'oranye']);
  assert.deepEqual(teksTempo({ sisa_hari: -40, sisa_hari_lelang: 12 }), [
    'batas tebus 12 hari',
    'merah',
  ]);
});

test('namaCocok: huruf besar/kecil & singkatan bank cocok, nama lain tidak', () => {
  assert.equal(namaCocok('AGUS PRASETYO', 'Agus Prasetyo'), true);
  assert.equal(namaCocok('AGUS PRASET', 'Agus Prasetyo'), true);
  assert.equal(namaCocok('SITI P.', 'Agus Prasetyo'), false);
  assert.equal(namaCocok('', 'Agus'), false);
});
