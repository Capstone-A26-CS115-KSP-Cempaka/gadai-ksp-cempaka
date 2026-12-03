// Tes kalimat saran yang bergantung pada bulan berjalan. Jalankan: npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catatan } from './catatan.js';

const periode = {
  dari: '2026-11',
  sampai: '2026-11',
  batas: '2026-11-27T10:42:13+07:00',
  sementara: true,
};

test('pendapatan: hanya bulan berjalan', () => {
  const d = {
    periode,
    total: 20_000_000,
    rata_rata: null,
    tertinggi: null,
    terendah: null,
    per_bulan: [{ bulan: '2026-11', total: 20_000_000 }],
  };
  assert.equal(
    catatan.pendapatanBunga(d),
    'Bulan berjalan baru Rp20,0 jt s.d. 27 Nov 2026, 10.42; belum ada bulan lengkap untuk dibandingkan',
  );
});

test('pendapatan: bulan lengkap tetap seperti sebelumnya', () => {
  const d = {
    periode: { ...periode, dari: '2026-09' },
    total: 1,
    rata_rata: 39_141_816.67,
    tertinggi: { bulan: '2026-04', total: 45_870_000 },
    terendah: { bulan: '2026-07', total: 35_178_200 },
  };
  assert.equal(
    catatan.pendapatanBunga(d),
    'Rata-rata Rp39,1 jt/bulan. Tertinggi Apr (Rp45,9 jt), terendah Jul (Rp35,2 jt)',
  );
});

test('pendapatan: satu bulan lengkap menyebut sumber terbesar', () => {
  const d = {
    periode,
    total: 45_870_000,
    rata_rata: 45_870_000,
    porsi_bayar_bunga_persen: 81.6,
    tertinggi: { bulan: '2026-04', total: 45_870_000 },
    terendah: { bulan: '2026-04', total: 45_870_000 },
    per_bulan: [{ bulan: '2026-04', total: 45_870_000 }],
  };
  assert.equal(catatan.pendapatanBunga(d), 'Sebagian besar dari bayar bunga (81,6%)');
  assert.equal(
    catatan.pendapatanBunga({ ...d, porsi_bayar_bunga_persen: 30 }),
    'Sebagian besar dari bunga saat tebus (70,0%)',
  );
});

test('barang masuk', () => {
  const d = {
    total_gadai_baru: 3,
    per_jenis: [{ jenis_barang: 'TV', gadai_baru: 2, persen: 66.67 }],
  };
  assert.equal(
    catatan.barangMasuk(d),
    'Paling banyak masuk: TV (2 gadai, 66,7%). Siapkan ruang penyimpanannya',
  );
  assert.equal(
    catatan.barangMasuk({ total_gadai_baru: 0, per_jenis: [] }),
    'Belum ada barang masuk pada periode ini',
  );
});
