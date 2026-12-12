// Tes logika pilihan periode halaman Analitik. Jalankan: npm test (node --test, tanpa dependensi).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  bacaPeriode,
  bulanBerjalanWib,
  bulanTerkunci,
  daftarTahun,
  jumlahBulan,
  keteranganPeriode,
  klikBulan,
  labelPeriode,
  paramsApi,
  paramsSegmen,
  perluSegarkan,
  ubahParams,
} from './pilihanPeriode.js';
import { waktuBatas } from './format.js';

const INFO = { bulanBerjalan: '2026-11', bulanPertama: '2021-11' };
const baca = (q, info = INFO) => bacaPeriode(new URLSearchParams(q), info);
const ubah = (q, p, berjalan = '2026-11') =>
  ubahParams(new URLSearchParams(q), p, berjalan).toString();

test('bawaan = 6 bln terakhir sampai saat ini', () => {
  assert.deepEqual(baca(''), {
    tab: 'ringkasan',
    mode: 'rentang',
    dari: '2026-06',
    bulan: '2026-11',
    rentang: 6,
    langsung: true,
  });
  assert.deepEqual([baca('rentang=3').rentang, baca('rentang=3').dari], [3, '2026-09']);
  assert.equal(baca('rentang=12').dari, '2025-12');
});

test('pintasan selalu berakhir di bulan berjalan', () => {
  const p = baca('rentang=3', { bulanBerjalan: '2027-01', bulanPertama: '2021-11' });
  assert.deepEqual([p.dari, p.bulan], ['2026-11', '2027-01']);
});

test('rentang pilihan sendiri yang berakhir di bulan lampau', () => {
  assert.deepEqual(baca('dari=2026-05&sampai=2026-10&tab=segmen'), {
    tab: 'segmen',
    mode: 'rentang',
    dari: '2026-05',
    bulan: '2026-10',
    rentang: null,
    langsung: false,
  });
  assert.equal(baca('dari=2026-05&sampai=2026-11').langsung, true);
});

test('rentang lintas tahun dan tepat 12 bulan', () => {
  const p = baca('dari=2025-11&sampai=2026-04');
  assert.deepEqual([p.mode, p.dari, p.bulan], ['rentang', '2025-11', '2026-04']);
  assert.equal(baca('dari=2024-11&sampai=2025-10').mode, 'rentang');
});

test('dari sama dengan sampai = satu bulan', () => {
  const p = baca('dari=2026-05&sampai=2026-05');
  assert.deepEqual([p.mode, p.dari, p.bulan], ['bulan', '2026-05', '2026-05']);
});

test('rentang tidak sah jatuh ke bawaan', () => {
  for (const q of [
    'dari=2024-11&sampai=2025-11', // 13 bulan
    'dari=2026-10&sampai=2026-05', // terbalik
    'dari=2026-10&sampai=2026-12', // melewati bulan berjalan
    'dari=2021-10&sampai=2022-03', // sebelum ada data
    'dari=2026-5&sampai=2026-10',
    'dari=2026-05',
    'sampai=2026-10',
  ]) {
    const p = baca(q);
    assert.deepEqual([p.mode, p.rentang], ['rentang', 6], q);
  }
});

test('rentang pilihan menang atas alamat lama', () => {
  assert.equal(baca('dari=2026-05&sampai=2026-10&bulan=2026-02&rentang=3').dari, '2026-05');
});

test('satu bulan, termasuk tahun lalu', () => {
  assert.deepEqual(baca('bulan=2026-09'), {
    tab: 'ringkasan',
    mode: 'bulan',
    dari: '2026-09',
    bulan: '2026-09',
    rentang: null,
    langsung: false,
  });
  assert.equal(baca('bulan=2026-11').langsung, true);
  assert.equal(baca('bulan=2025-10').mode, 'bulan');
  assert.equal(baca('bulan=2026-11&rentang=3').mode, 'bulan');
});

test('bulan tidak sah diabaikan', () => {
  for (const q of ['bulan=2021-10', 'bulan=2026-12', 'bulan=2026-1', 'bulan=abc', 'rentang=5']) {
    const p = baca(q);
    assert.deepEqual([p.mode, p.bulan, p.rentang], ['rentang', '2026-11', 6], q);
  }
});

test('alamat lama ?tahun= dibaca sebagai Jan–Des', () => {
  const p = baca('tahun=2025&rentang=3');
  assert.deepEqual([p.mode, p.dari, p.bulan, p.langsung], ['rentang', '2025-01', '2025-12', false]);
  assert.equal(baca('tahun=2021').dari, '2021-11'); // data mulai Nov 2021
  assert.equal(
    baca('tahun=2021', { bulanBerjalan: '2026-11', bulanPertama: '2021-12' }).mode,
    'bulan',
  );
  for (const q of ['tahun=2026', 'tahun=2020', 'tahun=20x5']) assert.equal(baca(q).rentang, 6, q);
});

test('sebelum info dimuat: batas bawah tidak diperiksa', () => {
  const info = { bulanBerjalan: '2026-11', bulanPertama: undefined };
  assert.equal(baca('dari=2019-05&sampai=2019-10', info).dari, '2019-05');
  assert.equal(baca('tahun=2019', info).dari, '2019-01');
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
  assert.deepEqual(paramsApi(baca('dari=2026-05&sampai=2026-10')), {
    berperiode: { bulan_akhir: '2026-10', jumlah_bulan: 6 },
    snapshot: { bulan_akhir: '2026-10' },
  });
  assert.equal(paramsApi(baca('dari=2025-11&sampai=2026-10')).berperiode.jumlah_bulan, 12);
});

test('paramsApi tidak mundur melewati bulan pertama data', () => {
  assert.equal(paramsApi(baca('tahun=2021'), '2021-11').berperiode.jumlah_bulan, 2);
  const awal = { bulanBerjalan: '2022-02', bulanPertama: '2021-11' };
  assert.equal(paramsApi(baca('rentang=12', awal), '2021-11').berperiode.jumlah_bulan, 4);
  // Tanpa info bulan pertama (belum dimuat): tidak dipotong.
  assert.equal(paramsApi(baca('rentang=12', awal)).berperiode.jumlah_bulan, 12);
});

test('jumlahBulan', () => {
  assert.equal(jumlahBulan('2026-05', '2026-10'), 6);
  assert.equal(jumlahBulan('2025-11', '2026-04'), 6);
  assert.equal(jumlahBulan('2026-10', '2026-10'), 1);
});

test('labelPeriode', () => {
  assert.equal(labelPeriode(baca('')), 'Jun – Nov 2026');
  assert.equal(labelPeriode(baca('dari=2026-05&sampai=2026-10')), 'Mei – Okt 2026');
  assert.equal(labelPeriode(baca('dari=2025-11&sampai=2026-04')), 'Nov 2025 – Apr 2026');
  assert.equal(labelPeriode(baca('bulan=2026-09')), 'Sep 2026');
});

test('daftarTahun hanya tahun yang punya data', () => {
  assert.deepEqual(daftarTahun(INFO), [2021, 2022, 2023, 2024, 2025, 2026]);
  assert.deepEqual(daftarTahun({ bulanBerjalan: '2026-11', bulanPertama: '2026-09' }), [2026]);
  assert.deepEqual(daftarTahun({ bulanBerjalan: '2026-11', bulanPertama: null }), [2026]);
});

test('bulanTerkunci: sebelum data, bulan mendatang, dan batas 12 bulan', () => {
  const kunci = (k, awal = null, info = INFO) => bulanTerkunci(k, { ...info, awal });
  assert.equal(kunci('2021-10'), 'Belum ada data');
  assert.equal(kunci('2021-11'), null);
  assert.equal(kunci('2026-11'), null);
  assert.equal(kunci('2026-12'), 'Belum ada data');
  // Sedang memilih bulan kedua dari Mei 2026: maju atau mundur paling jauh 12 bulan.
  assert.equal(kunci('2025-06', '2026-05'), null);
  assert.equal(kunci('2025-05', '2026-05'), 'Maks. 12 bulan');
  assert.equal(kunci('2025-01', '2025-05'), null);
  assert.equal(kunci('2026-04', '2025-05'), null);
  assert.equal(kunci('2026-05', '2025-05'), 'Maks. 12 bulan');
  // Belum ada data sama sekali: hanya bulan berjalan.
  const kosong = { bulanBerjalan: '2026-11', bulanPertama: null };
  assert.equal(kunci('2026-11', null, kosong), null);
  assert.equal(kunci('2026-10', null, kosong), 'Belum ada data');
});

test('klikBulan: dua klik membentuk rentang', () => {
  let p = klikBulan({ awal: null, akhir: null }, '2026-05');
  assert.deepEqual(p, { awal: '2026-05', akhir: null });
  p = klikBulan(p, '2026-10');
  assert.deepEqual(p, { awal: '2026-05', akhir: '2026-10' });
  // Klik ketiga memulai pilihan baru.
  p = klikBulan(p, '2026-08');
  assert.deepEqual(p, { awal: '2026-08', akhir: null });
  // Bulan kedua lebih awal: urutannya dibalik.
  assert.deepEqual(klikBulan(p, '2026-03'), { awal: '2026-03', akhir: '2026-08' });
  // Bulan yang sama dua kali = satu bulan.
  assert.deepEqual(klikBulan(p, '2026-08'), { awal: '2026-08', akhir: '2026-08' });
});

test('ubahParams: rentang pilihan sendiri', () => {
  assert.equal(
    ubah('rentang=3&tab=segmen', { dari: '2026-05', sampai: '2026-10' }),
    'tab=segmen&dari=2026-05&sampai=2026-10',
  );
  assert.equal(ubah('tahun=2025', { dari: '2026-05', sampai: '2026-05' }), 'bulan=2026-05');
  assert.equal(
    ubah('dari=2026-05&sampai=2026-10', { dari: '2026-05', sampai: '2026-11' }),
    'dari=2026-05&sampai=2026-11',
  );
});

test('ubahParams: 3/6/12 bulan sampai bulan berjalan jadi pintasan', () => {
  assert.equal(ubah('bulan=2026-02', { dari: '2026-09', sampai: '2026-11' }), 'rentang=3');
  assert.equal(ubah('rentang=3', { dari: '2026-06', sampai: '2026-11' }), '');
  assert.equal(ubah('', { dari: '2025-12', sampai: '2026-11' }), 'rentang=12');
});

test('ubahParams: pintasan menghapus pilihan lain', () => {
  assert.equal(
    ubah('dari=2026-05&sampai=2026-10&tab=segmen', { rentang: 3 }),
    'tab=segmen&rentang=3',
  );
  assert.equal(ubah('bulan=2026-09', { rentang: 6 }), '');
  assert.equal(ubah('tahun=2025', { rentang: 12 }), 'rentang=12');
  const p = new URLSearchParams('rentang=3');
  ubahParams(p, { dari: '2026-05', sampai: '2026-10' }, '2026-11');
  assert.equal(p.toString(), 'rentang=3'); // masukan tidak diubah
});

test('ubahParams: ganti tab tidak mengubah periode', () => {
  assert.equal(
    ubah('dari=2026-05&sampai=2026-10', { tab: 'segmen' }),
    'dari=2026-05&sampai=2026-10&tab=segmen',
  );
  assert.equal(ubah('tab=segmen', { tab: 'ringkasan' }), '');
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
  for (const q of ['rentang=3', 'bulan=2026-10', 'dari=2026-05&sampai=2026-10', ''])
    assert.equal(keteranganPeriode(baca(`${q}&tab=segmen`)), null, q);
});

test('keteranganPeriode: tab Ringkasan mengikuti mode', () => {
  assert.equal(
    keteranganPeriode(baca('rentang=3')),
    '3 bln terakhir: Sep–Nov 2026, sampai saat ini',
  );
  assert.equal(
    keteranganPeriode(baca('rentang=12')),
    '12 bln terakhir: Des 2025–Nov 2026, sampai saat ini',
  );
  assert.equal(keteranganPeriode(baca('bulan=2026-10')), 'Hanya Okt 2026');
  assert.equal(keteranganPeriode(baca('dari=2026-05&sampai=2026-10')), 'Mei–Okt 2026, 6 bulan');
  assert.equal(keteranganPeriode(baca('tahun=2025')), 'Jan–Des 2025, 12 bulan');
});

test('tab Segmen selalu per hari ini dan selalu diperbarui', () => {
  // Pilihan periode di Ringkasan tidak memengaruhi tab Segmen.
  assert.deepEqual(paramsSegmen('2026-11'), { bulan_akhir: '2026-11' });
  assert.equal(perluSegarkan(baca('dari=2026-05&sampai=2026-10&tab=segmen')), true);
  assert.equal(perluSegarkan(baca('dari=2026-05&sampai=2026-10')), false);
  assert.equal(perluSegarkan(baca('bulan=2026-10')), false);
  assert.equal(perluSegarkan(baca('')), true);
});
