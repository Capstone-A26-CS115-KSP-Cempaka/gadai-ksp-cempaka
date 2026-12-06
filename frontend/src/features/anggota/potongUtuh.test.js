// Tes pemecah TeksUtuh. Jalankan: npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { potongUtuh } from './potongUtuh.js';

const utuh = (t) => potongUtuh(t).filter((_, i) => i % 2);

test('kode, tanggal, ke-N, nominal dijaga utuh', () => {
  assert.deepEqual(
    utuh('Bunga bulan ke-2–3 GD-2611-0001 sebesar Rp 27.200, kuitansi KW-261125-012.'),
    ['ke-2–3', 'GD-2611-0001', 'Rp 27.200', 'KW-261125-012'],
  );
  assert.deepEqual(utuh('jatuh tempo 1 Februari 2027 dan 8 Des 2026'), [
    '1 Februari 2027',
    '8 Des 2026',
  ]);
});

test('teks utuh tersusun kembali; titik tengah jadi koma', () => {
  assert.equal(
    potongUtuh('GD-2612-0001 · Motor sudah ditebus.').join(''),
    'GD-2612-0001, Motor sudah ditebus.',
  );
  assert.deepEqual(potongUtuh('Akan datang'), ['Akan datang']);
});
