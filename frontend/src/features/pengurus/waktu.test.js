// Tes kolom WAKTU Aktivitas Terbaru di beranda Pengurus. Jalankan: npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { daftarTanggal, sisaWaktu, waktuAktivitas } from './waktu.js';

// 3 Des 2026 10.00 WIB
const sekarang = new Date('2026-12-03T03:00:00Z');

test('hari yang sama (WIB) → "Hari ini"', () => {
  assert.equal(waktuAktivitas('2026-12-03T03:12:00Z', sekarang), 'Hari ini, 10.12 WIB');
});

test('00.30 WIB masih hari ini walau tanggal UTC kemarin', () => {
  assert.equal(waktuAktivitas('2026-12-02T17:30:00Z', sekarang), 'Hari ini, 00.30 WIB');
});

test('sehari sebelumnya → "Kemarin"', () => {
  assert.equal(waktuAktivitas('2026-12-02T08:02:00Z', sekarang), 'Kemarin, 15.02 WIB');
});

test('lebih lama → tanggal pendek', () => {
  assert.equal(waktuAktivitas('2026-11-28T01:00:00Z', sekarang), '28 Nov, 08.00 WIB');
});

test('sisaWaktu: jam & menit, menit saja, habis', () => {
  assert.equal(sisaWaktu('2026-12-03T04:25:00Z', sekarang), '1 j 25 m');
  assert.equal(sisaWaktu('2026-12-03T03:12:00Z', sekarang), '12 m');
  assert.equal(sisaWaktu('2026-12-03T03:00:30Z', sekarang), '1 m');
  assert.equal(sisaWaktu('2026-12-03T02:59:00Z', sekarang), 'habis');
});

test('daftarTanggal mundur per hari, melewati pergantian bulan', () => {
  assert.deepEqual(daftarTanggal('2026-12-02', 3), ['2026-12-02', '2026-12-01', '2026-11-30']);
});
