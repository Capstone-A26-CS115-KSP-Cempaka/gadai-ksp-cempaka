// Tes simpanan hasil analitik (versi & generasi). Jalankan: npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buatSimpanan } from './simpanan.js';

test('respons versi lama yang datang terlambat tidak menimpa versi baru', () => {
  const s = buatSimpanan();
  const gen = s.generasi();
  assert.equal(s.simpan('tunggakan', 2, 'baru', gen), true);
  assert.equal(s.simpan('tunggakan', 1, 'lama', gen), false);
  assert.deepEqual(s.ambil('tunggakan', 2), { versi: 2, data: 'baru' });
  assert.equal(s.terakhir('tunggakan').data, 'baru');
});

test('respons dari halaman yang sudah ditutup tidak mengisi simpanan lagi', () => {
  const s = buatSimpanan();
  const gen = s.generasi(); // permintaan dimulai
  s.kosongkan(); // halaman ditutup
  assert.equal(s.simpan('rfm', 0, 'basi', gen), false);
  assert.equal(s.ambil('rfm', 0), undefined);
  assert.equal(s.simpan('rfm', 0, 'segar', s.generasi()), true);
});

test('ambil hanya cocok untuk versi yang sama; hapus membuang entri', () => {
  const s = buatSimpanan();
  s.simpan('info', 0, 'x', s.generasi());
  assert.equal(s.ambil('info', 1), undefined);
  assert.equal(s.terakhir('info').data, 'x');
  s.hapus('info');
  assert.equal(s.terakhir('info'), undefined);
});
