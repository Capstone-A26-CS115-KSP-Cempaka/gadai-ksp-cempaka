// Tes opsi animasi grafik analitik. Jalankan: npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { opsiAnimasi } from './animasi.js';

test('animasi tumbuh 700 ms, seri berikutnya menyusul 120 ms', () => {
  assert.deepEqual(opsiAnimasi(false), {
    isAnimationActive: true,
    animationDuration: 700,
    animationEasing: 'ease-out',
    animationBegin: 0,
  });
  assert.equal(opsiAnimasi(false, 1).animationBegin, 120);
});

test('kurangi gerak: tanpa animasi', () => {
  assert.deepEqual(opsiAnimasi(true, 1), { isAnimationActive: false });
});

test('animasi masuk sudah selesai: tanpa animasi lagi (label tidak berkedip saat pembaruan)', () => {
  assert.deepEqual(opsiAnimasi(false, 0, true), { isAnimationActive: false });
  assert.equal(opsiAnimasi(false, 0, false).isAnimationActive, true);
});
