// Tes logika pilihan periode halaman Analitik. Jalankan: npm test (node --test, tanpa dependensi).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bacaPeriode,
  keteranganPeriode,
  bulanBerjalanWib,
  opsiPeriode,
  paramsApi,
  paramsSegmen,
  perluSegarkan,
  ubahParams,
} from './pilihanPeriode.js';
import { waktuBatas } from './format.js';

const INFO = { bulanBerjalan: '2026-11', bulanPertama: '2021-11' };
const baca = (q, info = INFO) => bacaPeriode(new URLSearchParams(q), info);
const nilai = (info) => opsiPeriode(info).map((o) => o.nilai);

test('bawaan = 6 bln terakhir sampai saat ini', () => {
  assert.deepEqual(baca(''), {
    tab: 'ringkasan',
    mode: 'rentang',
    bulan: '2026-11',
    tahun: null,
    rentang: 6,
    langsung: true,
  });
  assert.equal(baca('rentang=3').rentang, 3);
});

test('satu bulan', () => {
  assert.deepEqual(baca('bulan=2026-09&tab=segmen'), {
    tab: 'segmen',
    mode: 'bulan',
    bulan: '2026-09',
    tahun: null,
    rentang: null,
    langsung: false,
  });
  assert.equal(baca('bulan=2026-11').langsung, true);
});

test('alamat lama bulan+rentang: bulan menang', () => {
  const p = baca('bulan=2026-11&rentang=3');
  assert.deepEqual([p.mode, p.rentang], ['bulan', null]);
});

test('bulan tidak sah diabaikan', () => {
  for (const q of ['bulan=2025-10', 'bulan=2026-12', 'bulan=2026-1', 'bulan=abc', 'rentang=5'])
    assert.equal(baca(q).bulan, '2026-11', q);
  assert.equal(baca('rentang=5').rentang, 6);
});

test('tahun lalu = setahun penuh', () => {
  assert.deepEqual(baca('tahun=2025&rentang=3'), {
    tab: 'ringkasan',
    mode: 'tahun',
    bulan: '2025-12',
    tahun: 2025,
    rentang: null,
    langsung: false,
  });
  assert.equal(baca('tahun=2024&bulan=2026-09').tahun, 2024);
});

test('tahun tidak sah diabaikan', () => {
  for (const q of ['tahun=2026', 'tahun=2020', 'tahun=20x5'])
    assert.equal(baca(q).mode, 'rentang', q);
});

test('pergantian bulan dalam mode rentang', () => {
  assert.equal(
    baca('rentang=3', { bulanBerjalan: '2026-12', bulanPertama: '2021-11' }).bulan,
    '2026-12',
  );
});

test('paramsApi per mode', () => {
  assert.deepEqual(paramsApi(baca('rentang=3')).berperiode, {
    bulan_akhir: '2026-11',
    jumlah_bulan: 3,
  });
  assert.deepEqual(paramsApi(baca('bulan=2026-09')), {
    berperiode: { bulan_akhir: '2026-09', jumlah_bulan: 1 },
    snapshot: { bulan_akhir: '2026-09' },
  });
  assert.deepEqual(paramsApi(baca('tahun=2025')).berperiode, {
    bulan_akhir: '2025-12',
    jumlah_bulan: 12,
  });
});

test('paramsApi tidak mundur melewati bulan pertama data', () => {
  assert.equal(paramsApi(baca('tahun=2021'), '2021-11').berperiode.jumlah_bulan, 2);
  assert.equal(paramsApi(baca('tahun=2022'), '2021-11').berperiode.jumlah_bulan, 12);
  const awal = { bulanBerjalan: '2022-02', bulanPertama: '2021-11' };
  assert.equal(paramsApi(baca('rentang=12', awal), '2021-11').berperiode.jumlah_bulan, 4);
  // Tanpa info bulan pertama (belum dimuat): tidak dipotong.
  assert.equal(paramsApi(baca('tahun=2021')).berperiode.jumlah_bulan, 12);
});

test('opsiPeriode', () => {
  const o = opsiPeriode(INFO);
  assert.deepEqual(
    o.map((x) => x.nilai),
    [
      '2026-11',
      '2026-10',
      '2026-09',
      '2026-08',
      '2026-07',
      '2026-06',
      '2026-05',
      '2026-04',
      '2026-03',
      '2026-02',
      '2026-01',
      '2025',
      '2024',
      '2023',
      '2022',
      '2021',
    ],
  );
  assert.deepEqual(
    [o[0].label, o[1].label, o[11].label],
    ['Nov 2026 (berjalan)', 'Okt 2026', 'Tahun 2025'],
  );
});

test('opsi Januari', () => {
  assert.deepEqual(nilai({ bulanBerjalan: '2027-01', bulanPertama: '2021-11' }), [
    '2027-01',
    '2026',
    '2025',
    '2024',
    '2023',
    '2022',
    '2021',
  ]);
});

test('data baru mulai tahun ini / belum ada data', () => {
  assert.deepEqual(nilai({ bulanBerjalan: '2026-11', bulanPertama: '2026-09' }), [
    '2026-11',
    '2026-10',
    '2026-09',
  ]);
  assert.deepEqual(nilai({ bulanBerjalan: '2026-11', bulanPertama: null }), ['2026-11']);
});

test('ubahParams: rentang dan periode saling menghapus', () => {
  const ubah = (q, p) => ubahParams(new URLSearchParams(q), p, '2026-11').toString();
  assert.equal(ubah('bulan=2026-09&tab=segmen', { rentang: 3 }), 'tab=segmen&rentang=3');
  assert.equal(ubah('bulan=2026-09', { rentang: 6 }), '');
  assert.equal(ubah('rentang=3', { periode: '2025' }), 'tahun=2025');
  assert.equal(ubah('rentang=3', { periode: '2026-11' }), 'bulan=2026-11');
  const p = new URLSearchParams('rentang=3');
  ubahParams(p, { periode: '2025' }, '2026-11');
  assert.equal(p.toString(), 'rentang=3'); // masukan tidak diubah
});

test('bulanBerjalanWib', () => {
  assert.equal(bulanBerjalanWib(new Date('2026-11-30T16:59:00Z')), '2026-11');
  assert.equal(bulanBerjalanWib(new Date('2026-11-30T17:00:00Z')), '2026-12');
});

test('waktuBatas', () => {
  assert.equal(
    waktuBatas({ batas: '2026-11-27T10:42:13+07:00', sementara: true }),
    '27 Nov 2026, 10.42',
  );
  assert.equal(waktuBatas({ batas: '2026-10-31T23:59:59+07:00', sementara: false }), '31 Okt 2026');
});

test('keteranganPeriode: tab Segmen tanpa keterangan', () => {
  for (const q of ['rentang=3', 'bulan=2026-10', 'tahun=2025', ''])
    assert.equal(keteranganPeriode(baca(`${q}&tab=segmen`), '2021-11'), null, q);
});

test('keteranganPeriode: tab Ringkasan mengikuti mode', () => {
  assert.equal(
    keteranganPeriode(baca('rentang=3'), '2021-11'),
    '3 bln terakhir: Sep–Nov 2026, sampai saat ini',
  );
  assert.equal(
    keteranganPeriode(baca('rentang=12'), '2021-11'),
    '12 bln terakhir: Des 2025–Nov 2026, sampai saat ini',
  );
  assert.equal(keteranganPeriode(baca('bulan=2026-10'), '2021-11'), 'Hanya Okt 2026');
  assert.equal(keteranganPeriode(baca('tahun=2025'), '2021-11'), 'Jan–Des 2025 (setahun penuh)');
  assert.equal(
    keteranganPeriode(baca('tahun=2021'), '2021-11'),
    'Nov–Des 2021 (data mulai Nov 2021)',
  );
});

test('tab Segmen selalu per hari ini dan selalu diperbarui', () => {
  // Pilihan bulan Okt di Ringkasan tidak memengaruhi tab Segmen.
  assert.deepEqual(paramsSegmen('2026-11'), { bulan_akhir: '2026-11' });
  assert.equal(perluSegarkan(baca('bulan=2026-10&tab=segmen')), true);
  assert.equal(perluSegarkan(baca('bulan=2026-10')), false);
  assert.equal(perluSegarkan(baca('')), true);
});
