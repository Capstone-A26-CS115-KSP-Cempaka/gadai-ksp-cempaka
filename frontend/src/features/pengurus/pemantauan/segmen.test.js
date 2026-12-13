// Tes tab Pemantauan dan filter kecil Mendekati/Melewati. Jalankan: npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bacaPenanda, namaPenanda, saringGrup, teksPenanda } from './segmen.js';

test('tab grup: semua isi grup', () => {
  assert.deepEqual(bacaPenanda('jatuh_tempo'), { tab: 'jatuh_tempo', sub: '' });
  assert.deepEqual(bacaPenanda('batas_lelang'), { tab: 'batas_lelang', sub: '' });
});

test('penanda tunggal (tautan Beranda) membuka tab grupnya dengan filter kecil terpilih', () => {
  assert.deepEqual(bacaPenanda('menunggak'), {
    tab: 'jatuh_tempo',
    sub: 'menunggak',
  });
  assert.deepEqual(bacaPenanda('mendekati_jatuh_tempo').tab, 'jatuh_tempo');
  assert.deepEqual(bacaPenanda('siap_lelang'), {
    tab: 'batas_lelang',
    sub: 'siap_lelang',
  });
  assert.deepEqual(bacaPenanda('mendekati_lelang').tab, 'batas_lelang');
});

test('tab Semua aktif dan Lelang tidak punya filter kecil', () => {
  assert.deepEqual(bacaPenanda(''), { tab: '', sub: '' });
  assert.deepEqual(bacaPenanda(null), { tab: '', sub: '' });
  assert.deepEqual(bacaPenanda('dilelang'), { tab: 'dilelang', sub: '' });
});

test('penanda tidak dikenal di URL dianggap Semua aktif', () => {
  assert.deepEqual(bacaPenanda('ngawur'), { tab: '', sub: '' });
});

test('teks status pembayaran: label + warna, null = Lancar', () => {
  assert.deepEqual(teksPenanda('siap_lelang'), ['Melewati batas lelang', 'text-[#912018]']);
  assert.equal(teksPenanda('menunggak')[0], 'Menunggak');
  assert.deepEqual(teksPenanda(null), ['Lancar', 'text-[#067647]']);
});

const data = [
  { kode: 'A', penanda: 'siap_lelang' },
  { kode: 'B', penanda: 'menunggak' },
  { kode: 'C', penanda: 'menunggak' },
  { kode: 'D', penanda: 'mendekati_jatuh_tempo' },
  { kode: 'E', penanda: null },
];

test('saring grup Jatuh tempo: mendekati + melewati, dengan jumlah per filter', () => {
  const semua = saringGrup(data, 'jatuh_tempo', '');
  assert.deepEqual(
    semua.daftar.map((t) => t.kode),
    ['B', 'C', 'D'],
  );
  assert.deepEqual(semua.jumlah, { mendekati_jatuh_tempo: 1, menunggak: 2 });
  const lewat = saringGrup(data, 'jatuh_tempo', 'menunggak');
  assert.deepEqual(
    lewat.daftar.map((t) => t.kode),
    ['B', 'C'],
  );
  assert.equal(lewat.isiGrup.length, 3);
});

test('saring grup Batas lelang dan tab tanpa grup', () => {
  assert.deepEqual(saringGrup(data, 'batas_lelang', '').jumlah, {
    mendekati_lelang: 0,
    siap_lelang: 1,
  });
  assert.equal(saringGrup(data, '', '').daftar.length, 5);
});

test('nama filter untuk kalimat kosong', () => {
  assert.equal(namaPenanda('jatuh_tempo', 'menunggak'), 'Melewati jatuh tempo');
  assert.equal(namaPenanda('batas_lelang', 'mendekati_lelang'), 'Mendekati batas lelang');
  assert.equal(namaPenanda('batas_lelang', ''), 'Batas lelang');
  assert.equal(namaPenanda('', ''), '');
});
