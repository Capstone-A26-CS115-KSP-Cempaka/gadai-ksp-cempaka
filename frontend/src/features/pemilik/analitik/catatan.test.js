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

test('lelang: jenis barang dan besar pinjaman tertinggi', () => {
  const d = {
    selesai: 706,
    dilelang: 59,
    per_jenis: [{ jenis_barang: 'Kipas Angin / AC', persen_dilelang: 16.67 }],
    per_kelompok: [
      { kelompok: '≤ 1 juta', persen_dilelang: 11.79 },
      { kelompok: '> 10 juta', persen_dilelang: 20 },
    ],
  };
  assert.equal(
    catatan.penyelesaian(d),
    'Kipas Angin / AC (16,7%) dan pinjaman > 10 jt (20,0%) paling sering berakhir lelang. Taksir lebih hati-hati',
  );
  assert.equal(catatan.penyelesaian({ ...d, dilelang: 0 }), 'Tidak ada gadai yang berakhir lelang');
});

test('wilayah: dua tertinggi, sisanya di atas rata-rata cukup jumlahnya', () => {
  const kec = (kecamatan, persen_dilelang) => ({ kecamatan, persen_dilelang });
  const d = {
    minimal_anggota: 10,
    rata_dilelang_persen: 6.97,
    kecamatan: [
      kec('Mejayan', 6.88),
      kec('Wonoasri', 7.09),
      kec('Pilangkenceng', 8.92),
      kec('Saradan', 8.36),
      kec('Gemarang', 3.42),
    ],
  };
  assert.equal(
    catatan.wilayah(d),
    'Periksa taksiran di Pilangkenceng, Saradan, dan 1 kecamatan lain di atas rata-rata',
  );
  assert.equal(
    catatan.wilayah({ ...d, rata_dilelang_persen: 7.5 }),
    'Periksa taksiran di Pilangkenceng dan Saradan (lelang tertinggi)',
  );
  assert.equal(
    catatan.wilayah({ ...d, kecamatan: [kec('Kare', 6.37)] }),
    'Periksa taksiran di Kare (lelang tertinggi)',
  );
});
