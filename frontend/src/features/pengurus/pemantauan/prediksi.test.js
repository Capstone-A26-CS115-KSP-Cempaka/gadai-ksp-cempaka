// Tes isi blok prediksi risiko di halaman Pemantauan (FR-19). Jalankan: npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chipRisiko, persen, ringkasPrediksi, tanggalPendek, urutkan } from './prediksi.js';

const prediksi = (label, p, alasan, jt = '2026-11-29') => ({
  label_risiko: label,
  probabilitas_menunggak: p,
  alasan,
  jatuh_tempo_target: jt,
  diperbarui_pada: '2026-11-28T17:30:05.000Z',
});

test('tinggi: kalimat utama, persen, dua alasan, dan saran dengan tanggal yang diprediksi', () => {
  const r = ringkasPrediksi(
    prediksi(
      'tinggi',
      0.923,
      '2 bulan bunga belum dibayar · sering telat: 52% jatuh tempo sebelumnya',
    ),
  );
  assert.deepEqual(r, {
    label: 'Tinggi',
    gaya: 'bg-[#fef3f2] text-[#b42318]',
    judul: 'Kemungkinan besar telat bayar',
    persen: '92%',
    tanggal: '29 Nov',
    alasan: ['2 bulan bunga belum dibayar', 'sering telat: 52% jatuh tempo sebelumnya'],
    saran: 'Ingatkan anggota sebelum 29 Nov',
  });
});

test('sedang: pantau; rendah: tanpa saran tindakan', () => {
  const s = ringkasPrediksi(
    prediksi('sedang', 0.123, 'telat 2 dari 6 jatuh tempo terakhir', '2026-12-15'),
  );
  assert.equal(s.judul, 'Mungkin telat bayar');
  assert.equal(s.saran, 'Pantau menjelang 15 Des');
  const r = ringkasPrediksi(prediksi('rendah', 0.031, 'tidak ada bunga tertunggak'));
  assert.equal(r.judul, 'Kemungkinan bayar tepat waktu');
  assert.equal(r.persen, '3%');
  assert.equal(r.saran, null);
  assert.deepEqual(r.alasan, ['tidak ada bunga tertunggak']);
});

test('tanpa prediksi atau label tidak dikenal → null', () => {
  assert.equal(ringkasPrediksi(null), null);
  assert.equal(ringkasPrediksi(undefined), null);
  assert.equal(ringkasPrediksi(prediksi('parah', 0.5, 'x')), null);
});

test('format tanggal dan persen', () => {
  assert.equal(tanggalPendek('2027-01-05'), '5 Jan');
  assert.equal(tanggalPendek('2026-12-31'), '31 Des');
  assert.equal(tanggalPendek('rusak'), '-');
  assert.equal(persen(0.004), '<1%');
  assert.equal(persen(0.005), '1%');
  assert.equal(persen(0.999), '100%');
  assert.equal(persen('0.687'), '69%'); // Decimal dari JSON bisa berupa teks
});

test('chip risiko dari ringkasan; "Belum ada" hanya bila ada', () => {
  const ringkasan = {
    total_aktif: 493,
    risiko: { tinggi: 112, sedang: 51, rendah: 330, belum_ada: 0 },
  };
  assert.deepEqual(chipRisiko(ringkasan), [
    ['', 'Semua', 493],
    ['tinggi', 'Tinggi', 112],
    ['sedang', 'Sedang', 51],
    ['rendah', 'Rendah', 330],
  ]);
  ringkasan.risiko.belum_ada = 2;
  assert.deepEqual(chipRisiko(ringkasan).at(-1), ['belum_ada', 'Belum ada', 2]);
  assert.equal(chipRisiko(undefined)[0][2], undefined); // masih memuat
});

test('urutkan peluang: tertinggi dulu, tanpa prediksi di akhir; bawaan = urutan server', () => {
  const data = [
    { kode: 'A', prediksi: prediksi('rendah', 0.05, 'x') },
    { kode: 'B', prediksi: null },
    { kode: 'C', prediksi: prediksi('tinggi', 0.92, 'x') },
    { kode: 'D', prediksi: prediksi('sedang', 0.12, 'x') },
  ];
  assert.deepEqual(
    urutkan(data, 'peluang').map((t) => t.kode),
    ['C', 'D', 'A', 'B'],
  );
  assert.equal(urutkan(data, 'mendesak'), data);
  assert.equal(urutkan(data, ''), data);
  assert.deepEqual(
    data.map((t) => t.kode),
    ['A', 'B', 'C', 'D'],
  ); // array asli tidak berubah
});
