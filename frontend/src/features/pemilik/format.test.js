// Tes rupiah ringkas di beranda Pemilik. Jalankan: npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cocokPantau, daftarBulan, rupiahRingkas, tanggalSingkat } from './format.js';

test('rupiahRingkas memilih satuan M / jt / rb', () => {
  assert.equal(rupiahRingkas(2_052_270_000), 'Rp 2,1 M');
  assert.equal(rupiahRingkas(742_500_000), 'Rp 742,5 jt');
  assert.equal(rupiahRingkas(28_084_800), 'Rp 28,1 jt');
  assert.equal(rupiahRingkas(13_000), 'Rp 13 rb');
  assert.equal(rupiahRingkas(0), 'Rp 0');
  assert.equal(rupiahRingkas(14_800_000, false), '14,8 jt');
});

test('tanggalSingkat memakai bulan pendek WIB', () => {
  assert.equal(tanggalSingkat('2026-12-02T17:30:00Z'), '3 Des 2026');
  assert.equal(tanggalSingkat(null), '—');
});

test('daftarBulan mundur dari bulan ini sampai bulan pengajuan pertama, lintas tahun', () => {
  assert.deepEqual(daftarBulan('2025-11', '2026-02'), ['2026-02', '2026-01', '2025-12', '2025-11']);
  assert.deepEqual(daftarBulan(null, '2026-12'), ['2026-12']);
  // Data "dari masa depan" (jam server/klien beda) tetap minimal bulan ini saja.
  assert.deepEqual(daftarBulan('2027-01', '2026-12'), ['2026-12']);
  assert.equal(daftarBulan('2021-11', '2026-12').length, 62);
});

test('cocokPantau: cari kode/nama/barang/kode anggota, risiko (termasuk belum ada), jenis', () => {
  const t = {
    kode: 'GD-2611-0001',
    nama_barang: 'Laptop Asus',
    jenis_barang_id: 2,
    anggota: { nama: 'Budi Santoso', kode_anggota: 'AG-0007' },
    prediksi: null,
  };
  const s = (o) => ({ cari: '', risiko: '', jenis: '', ...o });
  assert.ok(cocokPantau(t, s({})));
  assert.ok(cocokPantau(t, s({ cari: 'budi' })));
  assert.ok(cocokPantau(t, s({ cari: 'ag-0007' })));
  assert.ok(cocokPantau(t, s({ cari: 'ASUS' })));
  assert.ok(!cocokPantau(t, s({ cari: 'emas' })));
  assert.ok(cocokPantau(t, s({ risiko: 'belum_ada' })));
  assert.ok(!cocokPantau(t, s({ risiko: 'tinggi' })));
  assert.ok(cocokPantau({ ...t, prediksi: { label_risiko: 'tinggi' } }, s({ risiko: 'tinggi' })));
  assert.ok(cocokPantau(t, s({ jenis: '2' })));
  assert.ok(!cocokPantau(t, s({ jenis: '3' })));
});
