// Tes kolom Prediksi & pop up Hubungi di halaman Pemantauan (FR-19, FR-18). Jalankan: npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pilihanRisiko, ringkasPrediksi, tanggalPendek } from './prediksi.js';
import { formatNomorHp, keteranganPenanda, nomorPolos, sisaHari } from './kontak.js';

const prediksi = (label, p, alasan, jt = '2026-11-29') => ({
  label_risiko: label,
  probabilitas_menunggak: p,
  alasan,
  jatuh_tempo_target: jt,
  diperbarui_pada: '2026-11-28T17:30:05.000Z',
});

test('tinggi: label, warna, dan alasan apa adanya; tanpa persen', () => {
  const r = ringkasPrediksi(prediksi('tinggi', 0.923, 'Tunggakan 2 bulan · telat 8 dari 9'));
  assert.deepEqual(r, {
    label: 'Tinggi',
    kesimpulan: 'Kemungkinan besar akan telat bayar',
    gaya: 'bg-[#fef3f2] text-[#b42318]',
    alasan: 'Telat 8 dari 9',
    aksi: 'Hubungi anggota sebelum 29 Nov',
  });
  assert.equal('persen' in r, false);
});

test('alasan tanpa "Tunggakan N bulan" (sudah ada di Penanda), "Tanpa tunggakan" tetap', () => {
  assert.equal(ringkasPrediksi(prediksi('tinggi', 0.9, 'Tunggakan 3 bulan')).alasan, '');
  assert.equal(
    ringkasPrediksi(prediksi('sedang', 0.4, 'Telat 2 dari 6 terakhir · tunggakan 1 bulan')).alasan,
    'Telat 2 dari 6 terakhir',
  );
  assert.equal(
    ringkasPrediksi(prediksi('rendah', 0.05, 'Tanpa tunggakan · tidak pernah telat')).alasan,
    'Tanpa tunggakan, tidak pernah telat',
  );
});

test('kesimpulan diawali "Kemungkinan" sesuai label', () => {
  assert.equal(
    ringkasPrediksi(prediksi('sedang', 0.4, 'x')).kesimpulan,
    'Kemungkinan akan telat bayar',
  );
  assert.equal(
    ringkasPrediksi(prediksi('rendah', 0.05, 'x')).kesimpulan,
    'Kemungkinan besar akan bayar tepat waktu',
  );
});

test('aksi "Hubungi anggota" hanya untuk risiko tinggi', () => {
  assert.equal(ringkasPrediksi(prediksi('sedang', 0.4, 'Anggota baru')).aksi, null);
  assert.equal(ringkasPrediksi(prediksi('rendah', 0.05, 'Tanpa tunggakan')).aksi, null);
  // tanggal target rusak → tetap ada aksinya, tanpa tanggal
  assert.equal(ringkasPrediksi(prediksi('tinggi', 0.9, 'x', null)).aksi, 'Hubungi anggota');
});

test('sedang & rendah; alasan kosong atau berspasi dirapikan', () => {
  assert.equal(
    ringkasPrediksi(prediksi('sedang', 0.318, 'Telat 3 dari 6 terakhir')).label,
    'Sedang',
  );
  const r = ringkasPrediksi(prediksi('rendah', 0.031, ' Tanpa tunggakan ·  tidak pernah telat '));
  assert.equal(r.gaya, 'bg-[#ecfdf3] text-[#067647]');
  assert.equal(r.alasan, 'Tanpa tunggakan, tidak pernah telat');
  assert.equal(ringkasPrediksi(prediksi('rendah', 0.02, null)).alasan, '');
});

test('tanpa prediksi atau label tidak dikenal → null', () => {
  assert.equal(ringkasPrediksi(null), null);
  assert.equal(ringkasPrediksi(undefined), null);
  assert.equal(ringkasPrediksi(prediksi('parah', 0.5, 'x')), null);
});

test('format tanggal pendek', () => {
  assert.equal(tanggalPendek('2027-01-05'), '5 Jan');
  assert.equal(tanggalPendek('2026-12-31'), '31 Des');
  assert.equal(tanggalPendek('rusak'), '-');
});

test('dropdown prediksi: tanpa jumlah; "Belum ada" bila ada atau sedang dipilih', () => {
  const ringkasan = {
    total_aktif: 493,
    risiko: { tinggi: 77, sedang: 40, rendah: 225, belum_ada: 0 },
  };
  assert.deepEqual(pilihanRisiko(ringkasan), [
    ['', 'Semua prediksi'],
    ['tinggi', 'Prediksi tinggi'],
    ['sedang', 'Prediksi sedang'],
    ['rendah', 'Prediksi rendah'],
  ]);
  // dipilih lewat URL walau jumlahnya 0 → tetap ada supaya <select> menampilkan pilihan yang benar
  assert.deepEqual(pilihanRisiko(ringkasan, 'belum_ada').at(-1), [
    'belum_ada',
    'Belum ada prediksi',
  ]);
  ringkasan.risiko.belum_ada = 151;
  assert.deepEqual(pilihanRisiko(ringkasan).at(-1), ['belum_ada', 'Belum ada prediksi']);
  // masih memuat: pilihan dasar tetap ada
  assert.equal(pilihanRisiko(undefined).length, 4);
});

test('nomor HP: dikelompokkan 4 angka untuk dibaca, disalin tanpa tanda hubung', () => {
  assert.equal(formatNomorHp('081234567890'), '0812-3456-7890');
  assert.equal(formatNomorHp('0812345678901'), '0812-3456-7890-1');
  assert.equal(formatNomorHp('+62 812-3456-789'), '6281-2345-6789');
  assert.equal(formatNomorHp(''), '-');
  assert.equal(formatNomorHp(null), '-');
  assert.equal(nomorPolos('0812-3456-7890'), '081234567890');
});

test('keterangan penanda: tunggakan merah, jatuh tempo abu', () => {
  assert.equal(sisaHari(7), '7 hari lagi');
  assert.equal(sisaHari(0), 'jatuh tempo hari ini');
  assert.equal(sisaHari(-26), 'terlambat 26 hari');
  assert.deepEqual(keteranganPenanda({ bulan_tertunggak: 3, sisa_hari: -88 }, '14 Sep'), {
    teks: '3 bulan bunga, terlambat 88 hari',
    telat: true,
  });
  assert.deepEqual(keteranganPenanda({ bulan_tertunggak: 0, sisa_hari: 7 }, '18 Des'), {
    teks: 'Jatuh tempo 18 Des, 7 hari lagi',
    telat: false,
  });
});
