// Tes format rupiah ringkas. Jalankan: npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { juta } from './format.js';

test('di bawah Rp1 miliar ditulis juta, mulai Rp1 miliar ditulis miliar', () => {
  assert.equal(juta(999_940_000, 1), 'Rp999,9 jt');
  assert.equal(juta(1_000_000_000, 1), 'Rp1,00 miliar');
  assert.equal(juta(1_135_500_000, 1), 'Rp1,14 miliar');
  assert.equal(juta(null), '-');
});
