// Tes hitungan tampilan Pembayaran & Tebus. Jalankan: npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { namaCocok, teksTempo } from './hitung.js';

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
