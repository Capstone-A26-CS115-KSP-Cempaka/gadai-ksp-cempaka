// Tes hitungan What-if Simulator. Jalankan: npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simulasiBunga, simulasiTunggakan } from './whatif.js';

test('bunga naik dari 2% ke 2,5% menaikkan pendapatan seperempat', () => {
  assert.deepEqual(simulasiBunga({ pendapatan: 200_000_000, tarif: 2, target: 2.5 }), {
    aktual: 200_000_000,
    estimasi: 250_000_000,
    selisih: 50_000_000,
  });
});

test('rasio tunggakan 10% turun ke 5% memotong pinjaman menunggak separuh', () => {
  const hasil = simulasiTunggakan({
    gadaiAktif: 100,
    menunggak: 10,
    pinjamanMenunggak: 50_000_000,
    target: 5,
  });
  assert.deepEqual(hasil, {
    rasio: 10,
    aktual: 50_000_000,
    estimasi: 25_000_000,
    selisih: -25_000_000,
    menunggakEstimasi: 5,
  });
});

test('data aktual kosong atau nol tidak disimulasikan', () => {
  assert.equal(simulasiBunga({ pendapatan: 0, tarif: 2, target: 3 }), null);
  assert.equal(simulasiBunga({ pendapatan: 1000, tarif: undefined, target: 3 }), null);
  assert.equal(simulasiTunggakan({ gadaiAktif: 50, menunggak: 0, target: 5 }), null);
});
