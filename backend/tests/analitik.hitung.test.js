/**
 * Tes rumus analitik (tanpa basis data).
 * 1) Kasus batas dengan data kecil buatan.
 * 2) Kontrak dengan notebook: CSV seeder di dashboard/data/processed dihitung untuk Mei–Okt 2026
 *    dan hasilnya harus sama dengan explanatory-analysis.ipynb.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { bacaCsv, waktu } from '../prisma/seed-data-science.js';
import {
  BAGIAN,
  barangMasuk,
  binning,
  gadaiAktifPada,
  infoPeriode,
  jenisBarang,
  kecamatan,
  kelompokPinjaman,
  kelompokTelat,
  keWib,
  median,
  pendapatanBunga,
  penyelesaian,
  periode,
  persen,
  rfm,
  rfmAnggota,
  SEGMEN_KODE,
  transaksiHarian,
  tunggakan,
  wilayah,
} from '../src/modules/analitik/analitik.hitung.js';

const DIR_CSV = path.resolve(import.meta.dirname, '../../dashboard/data/processed');
const SEKARANG = new Date('2026-11-24T05:00:00Z'); // 24 Nov 2026 12.00 WIB

/** "2026-02-28 23:30" (jam WIB) -> Date berjam WIB, seperti hasil keWib. */
const wib = (s) => new Date(`${s.replace(' ', 'T')}:00Z`);
const trx = (kode, gadai, lain = {}) => ({
  kode,
  anggota: lain.anggota ?? 'A1',
  jenis: lain.jenis ?? 'TV',
  pinjaman: lain.pinjaman ?? 1_000_000,
  gadai: wib(gadai),
  tebus: lain.tebus ? wib(lain.tebus) : null,
  lelang: lain.lelang ? wib(lain.lelang) : null,
  bungaTebus: lain.bungaTebus ?? 0,
});
const bayar = (kode, waktuBayar, bulanSampai, nominal = 20_000) => ({
  kode,
  bayar: wib(waktuBayar),
  bulanSampai,
  nominal,
});

describe('dasar', () => {
  it('keWib menggeser +7 jam', () => {
    expect(keWib(new Date('2026-10-31T17:30:00Z')).toISOString()).toBe('2026-11-01T00:30:00.000Z');
    expect(keWib(null)).toBeNull();
  });

  it('persen dengan pembagi nol → null', () => {
    expect(persen(1, 3)).toBe(33.33);
    expect(persen(1, 0)).toBeNull();
  });

  it('median seperti pandas', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([])).toBeNull();
  });

  it('kelompok pinjaman dan lama telat inklusif kanan', () => {
    expect(kelompokPinjaman(1_000_000)).toBe('≤ 1 juta');
    expect(kelompokPinjaman(1_000_001)).toBe('1–5 juta');
    expect(kelompokPinjaman(10_000_000)).toBe('5–10 juta');
    expect(kelompokPinjaman(10_000_001)).toBe('> 10 juta');
    expect(kelompokTelat(30)).toBe('1–30 hari');
    expect(kelompokTelat(31)).toBe('31–60 hari');
    expect(kelompokTelat(61)).toBe('> 60 hari');
    expect(kelompokTelat(0)).toBeNull();
  });

  it('kecamatan dari alamat', () => {
    expect(kecamatan('RT 02 RW 03, Desa Morang, Kec. Kare, Kab. Madiun')).toBe('Kare');
    expect(kecamatan('Jl. Pahlawan 5, Madiun')).toBe('Tidak diketahui');
    expect(kecamatan(null)).toBe('Tidak diketahui');
  });
});

describe('periode', () => {
  it('bawaan = bulan lalu (WIB), 6 bulan ke belakang', () => {
    const p = periode(undefined, 6, SEKARANG);
    expect(infoPeriode(p)).toEqual({
      dari: '2026-05',
      sampai: '2026-10',
      batas: '2026-10-31T23:59:59+07:00',
      sementara: false,
    });
    expect(p.bulan.map((b) => b.bulan)).toEqual([
      '2026-05',
      '2026-06',
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
    ]);
    expect(p.akhir.toISOString()).toBe('2026-10-31T00:00:00.000Z');
  });

  it('melewati pergantian tahun', () => {
    const p = periode(undefined, 12, new Date('2027-01-05T03:00:00Z'));
    expect([p.dari, p.sampai]).toEqual(['2026-01', '2026-12']);
  });

  it('bulan dihitung menurut WIB, bukan UTC', () => {
    // 30 Nov 18.00 UTC = 1 Des 01.00 WIB -> bulan lalu = November
    expect(periode(undefined, 1, new Date('2026-11-30T18:00:00Z')).sampai).toBe('2026-11');
  });

  it('bulan berjalan = sementara, batas = sekarang', () => {
    const p = periode('2026-11', 6, SEKARANG);
    expect(infoPeriode(p)).toEqual({
      dari: '2026-06',
      sampai: '2026-11',
      batas: '2026-11-24T12:00:00+07:00',
      sementara: true,
    });
    expect(p.akhir.toISOString()).toBe('2026-11-24T00:00:00.000Z');
  });
});

describe('gadai aktif dan tunggakan (kasus batas)', () => {
  const p = periode('2026-03', 2, SEKARANG); // Feb–Mar 2026

  it('31 Jan + 1 bulan = 28 Feb; jatuh tempo tepat di akhir bulan belum menunggak', () => {
    const [feb] = gadaiAktifPada([trx('G1', '2026-01-31 10:00')], [], p.bulan[0]);
    expect(feb.jatuhTempo.toISOString().slice(0, 10)).toBe('2026-02-28');
    expect(feb.menunggak).toBe(false);
    const [mar] = gadaiAktifPada([trx('G1', '2026-01-31 10:00')], [], p.bulan[1]);
    expect(mar.hariTelat).toBe(31);
    expect(mar.menunggak).toBe(true);
  });

  it('bayar di hari terakhir pukul 23.30 tetap dihitung untuk bulan itu', () => {
    const t = [trx('G1', '2026-01-15 09:00')];
    const [mar] = gadaiAktifPada(t, [bayar('G1', '2026-03-31 23:30', 2)], p.bulan[1]);
    expect(mar.jatuhTempo.toISOString().slice(0, 10)).toBe('2026-04-15');
    expect(mar.menunggak).toBe(false);
  });

  it('bayar setelah batas belum dihitung', () => {
    const t = [trx('G1', '2026-01-15 09:00')];
    const [mar] = gadaiAktifPada(t, [bayar('G1', '2026-04-01 08:00', 3)], p.bulan[1]);
    expect(mar.menunggak).toBe(true);
  });

  it('ditebus sebelum batas tidak aktif; dilelang setelah batas masih aktif', () => {
    const t = [
      trx('G1', '2026-01-10 09:00', { tebus: '2026-03-20 10:00' }),
      trx('G2', '2026-01-10 09:00', { lelang: '2026-04-05 10:00' }),
    ];
    expect(gadaiAktifPada(t, [], p.bulan[1]).map((x) => x.kode)).toEqual(['G2']);
  });

  it('tunggakan per bulan dan rata-rata gabungan', () => {
    // G2 digadai 5 Mar (jatuh tempo 5 Apr): belum aktif di Februari, belum menunggak di Maret
    const t = [trx('G1', '2026-01-31 10:00'), trx('G2', '2026-03-05 10:00', { jenis: 'Motor' })];
    const hasil = tunggakan({ transaksi: t, pembayaran: [] }, p);
    expect(hasil.per_bulan).toEqual([
      { bulan: '2026-02', gadai_aktif: 1, menunggak: 0, persen: 0, pinjaman_menunggak: 0 },
      { bulan: '2026-03', gadai_aktif: 2, menunggak: 1, persen: 50, pinjaman_menunggak: 1_000_000 },
    ]);
    expect(hasil.rata_rata_persen).toBe(33.33);
    expect(hasil.per_jenis[0]).toEqual({
      jenis_barang: 'TV',
      gadai_aktif: 2,
      menunggak: 1,
      persen: 50,
    });
  });
});

describe('bagian lain (kasus batas)', () => {
  const p = periode('2026-03', 2, SEKARANG);

  it('penyelesaian: lelang setelah batas tidak dihitung', () => {
    const t = [
      trx('G1', '2026-01-10 09:00', { tebus: '2026-02-10 10:00' }),
      trx('G2', '2026-01-10 09:00', { lelang: '2026-03-10 10:00', pinjaman: 12_000_000 }),
      trx('G3', '2026-01-10 09:00', { lelang: '2026-04-02 10:00' }),
    ];
    const hasil = penyelesaian({ transaksi: t }, p);
    expect([hasil.selesai, hasil.ditebus, hasil.dilelang]).toEqual([2, 1, 1]);
    expect(hasil.per_kelompok.find((k) => k.kelompok === '> 10 juta').persen_dilelang).toBe(100);
    expect(hasil.per_kelompok.find((k) => k.kelompok === '5–10 juta').persen_dilelang).toBeNull();
  });

  it('pendapatan bunga: bulan tanpa data tetap muncul bernilai 0', () => {
    const t = [trx('G1', '2026-01-10 09:00', { tebus: '2026-03-10 10:00', bungaTebus: 20_000 })];
    const hasil = pendapatanBunga({ transaksi: t, pembayaran: [] }, p);
    expect(hasil.per_bulan).toEqual([
      { bulan: '2026-02', bayar_bunga: 0, bunga_tebus: 0, total: 0, pertumbuhan_persen: null },
      {
        bulan: '2026-03',
        bayar_bunga: 0,
        bunga_tebus: 20_000,
        total: 20_000,
        pertumbuhan_persen: null,
      },
    ]);
    expect(hasil.selisih_persen).toBeNull();
  });

  it('pendapatan bunga bulan berjalan: tidak ikut rata-rata, tertinggi, terendah', () => {
    const pb = periode('2026-11', 3, SEKARANG); // Sep–Nov, Nov sementara (s.d. 24 Nov 12.00)
    const t = [trx('G1', '2026-08-01 09:00')];
    const b = [
      bayar('G1', '2026-09-05 10:00', 1, 100_000),
      bayar('G1', '2026-10-05 10:00', 2, 200_000),
      bayar('G1', '2026-11-05 10:00', 3, 10_000),
    ];
    const h = pendapatanBunga({ transaksi: t, pembayaran: b }, pb);
    expect(h.per_bulan.map((x) => [x.bulan, x.total, x.pertumbuhan_persen])).toEqual([
      ['2026-09', 100_000, null],
      ['2026-10', 200_000, 100],
      ['2026-11', 10_000, null],
    ]);
    expect(h.total).toBe(310_000);
    expect([h.rata_rata, h.tertinggi, h.terendah, h.selisih_persen]).toEqual([
      150_000,
      { bulan: '2026-10', total: 200_000 },
      { bulan: '2026-09', total: 100_000 },
      100,
    ]);
  });

  it('pendapatan bunga hanya bulan berjalan: ringkasan null', () => {
    const h = pendapatanBunga({ transaksi: [], pembayaran: [] }, periode('2026-11', 1, SEKARANG));
    expect([h.rata_rata, h.tertinggi, h.terendah, h.selisih_persen]).toEqual([
      null,
      null,
      null,
      null,
    ]);
  });

  it('barang masuk: gadai baru per jenis dalam periode', () => {
    const t = [
      trx('G1', '2026-01-10 09:00', { jenis: 'TV' }), // sebelum periode
      trx('G2', '2026-02-05 09:00', { jenis: 'TV', pinjaman: 1_000_000 }),
      trx('G3', '2026-03-01 09:00', { jenis: 'Motor', pinjaman: 10_000_000 }),
      trx('G4', '2026-03-20 09:00', { jenis: 'TV', pinjaman: 2_000_000 }),
      trx('G5', '2026-04-02 09:00', { jenis: 'Motor' }), // setelah batas
    ];
    const h = barangMasuk({ transaksi: t }, p); // p = Feb–Mar 2026
    expect([h.total_gadai_baru, h.total_pinjaman, h.lima_teratas_persen]).toEqual([
      3, 13_000_000, 100,
    ]);
    expect(h.per_jenis).toEqual([
      { jenis_barang: 'TV', gadai_baru: 2, persen: 66.67, pinjaman: 3_000_000, teratas: true },
      { jenis_barang: 'Motor', gadai_baru: 1, persen: 33.33, pinjaman: 10_000_000, teratas: true },
    ]);
  });

  it('data kosong tidak membuat galat', () => {
    const kosong = { transaksi: [], pembayaran: [], anggota: [] };
    for (const { hitung } of Object.values(BAGIAN)) expect(() => hitung(kosong, p)).not.toThrow();
    expect(transaksiHarian(kosong, p).tersibuk).toBeNull();
    expect(rfm(kosong, p).batas_recency_hari).toBeNull();
    expect(wilayah(kosong, p).rata_menunggak_persen).toBeNull();
    expect(barangMasuk(kosong, p)).toMatchObject({
      total_gadai_baru: 0,
      per_jenis: [],
      lima_teratas_persen: null,
    });
    expect(rfmAnggota(kosong, p, 'Pasif Bernilai Tinggi')).toMatchObject({
      jumlah: 0,
      anggota: [],
    });
  });

  it('daftar anggota RFM: profil, gadai aktif per batas, urut total pinjaman', () => {
    // Acuan 31 Mar 23.59. Median recency 50 hari, median monetary 5,4 juta.
    // A1 & A2: gadai terakhir Jan, pinjaman besar -> Pasif Bernilai Tinggi; A3 & A4: Aktif Rendah.
    const t = [
      trx('G1', '2026-01-05 09:00', {
        anggota: 'A1',
        pinjaman: 9_000_000,
        tebus: '2026-02-01 10:00',
      }),
      trx('G2', '2026-01-20 09:00', {
        anggota: 'A1',
        pinjaman: 1_000_000,
        tebus: '2026-04-02 10:00',
      }),
      trx('G3', '2026-01-10 09:00', { anggota: 'A2', pinjaman: 12_000_000 }),
      trx('G4', '2026-03-01 09:00', { anggota: 'A3', pinjaman: 500_000 }),
      trx('G5', '2026-03-20 09:00', { anggota: 'A4', pinjaman: 800_000 }),
      trx('G6', '2026-04-05 09:00', { anggota: 'A2', pinjaman: 1_000_000 }), // setelah batas
    ];
    const anggota = [
      { anggota: 'A1', kode: 'AG-1', nama: 'Satu', telepon: '0811' },
      { anggota: 'A2', kode: 'AG-2', nama: 'Dua', telepon: '0812' },
    ];
    const h = rfmAnggota({ transaksi: t, anggota }, p, 'Pasif Bernilai Tinggi');
    expect(h.periode.sampai).toBe('2026-03');
    expect(h.anggota).toEqual([
      {
        kode_anggota: 'AG-2',
        nama: 'Dua',
        nomor_telepon: '0812',
        gadai_terakhir: '2026-01-10',
        hari_sejak: 80,
        jumlah_gadai: 1,
        total_pinjaman: 12_000_000,
        gadai_aktif: 1,
      },
      {
        kode_anggota: 'AG-1',
        nama: 'Satu',
        nomor_telepon: '0811',
        gadai_terakhir: '2026-01-20',
        hari_sejak: 70,
        jumlah_gadai: 2,
        total_pinjaman: 10_000_000,
        gadai_aktif: 1, // G2 ditebus setelah batas -> masih aktif per 31 Mar
      },
    ]);
    // Tanpa profil (anggota tidak ditemukan) tetap tampil dengan kolom profil null.
    const rendah = rfmAnggota({ transaksi: t, anggota }, p, 'Aktif Bernilai Rendah').anggota;
    expect(pilih(rendah, 'kode_anggota', 'nama', 'total_pinjaman')).toEqual([
      [null, null, 800_000],
      [null, null, 500_000],
    ]);
  });
});

// ---------- kontrak dengan notebook ----------

function dataCsv() {
  const w = (v) => keWib(waktu(v));
  const transaksi = bacaCsv(DIR_CSV, 'TransaksiGadai').map((r) => ({
    kode: r.kode,
    anggota: r.kode_anggota,
    jenis: r.jenis_barang,
    pinjaman: Number(r.pinjaman_disetujui),
    gadai: w(r.tanggal_gadai),
    tebus: w(r.tanggal_tebus),
    lelang: w(r.tanggal_lelang),
    bungaTebus: r.bunga_tebus === '' ? 0 : Number(r.bunga_tebus),
  }));
  const pembayaran = bacaCsv(DIR_CSV, 'PembayaranBunga')
    .filter((r) => r.status === 'valid')
    .map((r) => ({
      kode: r.kode_gadai,
      bayar: w(r.tanggal_bayar),
      bulanSampai: Number(r.bulan_sampai),
      nominal: Number(r.nominal),
    }));
  const anggota = bacaCsv(DIR_CSV, 'Anggota').map((r) => ({
    anggota: r.kode_anggota,
    alamat: r.alamat,
  }));
  return { transaksi, pembayaran, anggota };
}

const pilih = (arr, kunci, ...kolom) => arr.map((x) => [x[kunci], ...kolom.map((k) => x[k])]);

describe.skipIf(!fs.existsSync(path.join(DIR_CSV, 'TransaksiGadai.csv')))(
  'sama dengan explanatory-analysis.ipynb (Mei–Okt 2026)',
  () => {
    const data = dataCsv();
    const enam = periode(undefined, 6, SEKARANG);
    const satu = periode(undefined, 1, SEKARANG); // bagian snapshot, sama seperti service

    it('BQ1 tunggakan', () => {
      const h = tunggakan(data, enam);
      expect(h.rata_rata_persen).toBe(14.7);
      expect(pilih(h.per_bulan, 'bulan', 'gadai_aktif', 'menunggak', 'persen')).toEqual([
        ['2026-05', 616, 80, 12.99],
        ['2026-06', 613, 84, 13.7],
        ['2026-07', 643, 110, 17.11],
        ['2026-08', 651, 113, 17.36],
        ['2026-09', 615, 90, 14.63],
        ['2026-10', 616, 75, 12.18],
      ]);
      expect(pilih(h.per_jenis, 'jenis_barang', 'persen')).toEqual([
        ['Rice Cooker', 25.69],
        ['Kipas Angin / AC', 24.68],
        ['Kompor Gas', 23.26],
        ['Kulkas', 17.23],
        ['Smartphone', 15.41],
        ['Motor', 15.34],
        ['Sepeda', 15.21],
        ['TV', 14.52],
        ['Laptop', 11.7],
        ['Perhiasan Emas', 6.01],
      ]);
    });

    it('BQ2 transaksi harian', () => {
      const h = transaksiHarian(data, enam);
      expect([h.total_transaksi, h.hari_buka, h.tersibuk, h.tersepi]).toEqual([
        3944,
        157,
        'Senin',
        'Jumat',
      ]);
      expect(
        pilih(h.per_hari, 'hari', 'hari_buka', 'bayar_bunga', 'gadai_baru', 'tebus', 'total'),
      ).toEqual([
        ['Senin', 25, 22.24, 6.2, 5.8, 34.24],
        ['Selasa', 26, 17.54, 5.31, 4.08, 26.92],
        ['Rabu', 26, 16.73, 3.88, 5.15, 25.77],
        ['Kamis', 26, 16.69, 3.73, 4.46, 24.88],
        ['Jumat', 27, 13.48, 3.11, 2.52, 19.11],
        ['Sabtu', 27, 13.3, 4.37, 2.89, 20.56],
      ]);
    });

    it('BQ3 pendapatan bunga (12 bulan)', () => {
      const h = pendapatanBunga(data, periode(undefined, 12, SEKARANG));
      expect(h.periode.dari).toBe('2025-11');
      expect([h.total, h.rata_rata, h.porsi_bayar_bunga_persen, h.selisih_persen]).toEqual([
        469_701_800, 39_141_816.67, 81.29, 30.39,
      ]);
      expect(h.tertinggi).toEqual({ bulan: '2026-04', total: 45_870_000 });
      expect(h.terendah).toEqual({ bulan: '2026-07', total: 35_178_200 });
      expect(pilih(h.per_bulan, 'bulan', 'total').map(([, t]) => t)).toEqual([
        35_974_400, 39_417_600, 36_080_800, 37_478_400, 39_390_800, 45_870_000, 40_724_600,
        41_439_200, 35_178_200, 35_732_800, 43_295_400, 39_119_600,
      ]);
    });

    it('BQ4 jenis barang per 31 Okt 2026', () => {
      const h = jenisBarang(data, satu);
      expect([h.total_gadai_aktif, h.total_pinjaman, h.lima_teratas_persen]).toEqual([
        616, 2_032_160_000, 75.32,
      ]);
      expect(
        pilih(h.per_jenis, 'jenis_barang', 'gadai_aktif', 'persen', 'pinjaman', 'teratas'),
      ).toEqual([
        ['Motor', 113, 18.34, 945_650_000, true],
        ['Smartphone', 111, 18.02, 178_200_000, true],
        ['Laptop', 98, 15.91, 340_070_000, true],
        ['Perhiasan Emas', 95, 15.42, 386_970_000, true],
        ['TV', 47, 7.63, 79_180_000, true],
        ['Kulkas', 45, 7.31, 52_700_000, false],
        ['Sepeda', 34, 5.52, 37_400_000, false],
        ['Kipas Angin / AC', 27, 4.38, 4_400_000, false],
        ['Rice Cooker', 25, 4.06, 4_090_000, false],
        ['Kompor Gas', 21, 3.41, 3_500_000, false],
      ]);
    });

    it('BQ5 penyelesaian', () => {
      const h = penyelesaian(data, enam);
      expect([h.selesai, h.ditebus, h.dilelang, h.persen_ditebus, h.persen_dilelang]).toEqual([
        706, 647, 59, 91.64, 8.36,
      ]);
      expect(pilih(h.per_kelompok, 'kelompok', 'selesai', 'dilelang', 'persen_dilelang')).toEqual([
        ['≤ 1 juta', 229, 27, 11.79],
        ['1–5 juta', 303, 15, 4.95],
        ['5–10 juta', 134, 9, 6.72],
        ['> 10 juta', 40, 8, 20],
      ]);
      expect(pilih(h.per_jenis, 'jenis_barang', 'selesai', 'dilelang', 'persen_dilelang')).toEqual([
        ['Kipas Angin / AC', 30, 5, 16.67],
        ['Rice Cooker', 22, 3, 13.64],
        ['Motor', 129, 17, 13.18],
        ['Kompor Gas', 46, 6, 13.04],
        ['Smartphone', 153, 15, 9.8],
        ['Kulkas', 42, 4, 9.52],
        ['Sepeda', 43, 4, 9.3],
        ['TV', 59, 3, 5.08],
        ['Laptop', 88, 2, 2.27],
        ['Perhiasan Emas', 94, 0, 0],
      ]);
    });

    it('RFM', () => {
      const h = rfm(data, satu);
      expect([h.anggota, h.batas_recency_hari, h.batas_monetary]).toEqual([361, 74, 43_320_000]);
      expect(
        pilih(
          h.segmen,
          'segmen',
          'anggota',
          'persen_anggota',
          'rata_recency',
          'rata_frequency',
          'persen_pinjaman',
        ),
      ).toEqual([
        ['Aktif Bernilai Tinggi', 104, 28.81, 29.3, 24.64, 43.91],
        ['Pasif Bernilai Tinggi', 77, 21.33, 187.91, 20.45, 31.21],
        ['Aktif Bernilai Rendah', 78, 21.61, 35.06, 13.81, 11.72],
        ['Pasif Bernilai Rendah', 102, 28.25, 281.61, 11.57, 13.17],
      ]);
    });

    it('daftar anggota RFM = jumlah tiap segmen di /rfm', () => {
      const ringkas = rfm(data, satu).segmen;
      for (const nama of Object.values(SEGMEN_KODE)) {
        const h = rfmAnggota({ ...data, anggota: [] }, satu, nama);
        const s = ringkas.find((x) => x.segmen === nama);
        expect(h.jumlah).toBe(s.anggota);
        expect(h.anggota.reduce((n, a) => n + a.total_pinjaman, 0)).toBe(s.pinjaman);
        const urut = h.anggota.map((a) => a.total_pinjaman);
        expect(urut).toEqual([...urut].sort((x, y) => y - x));
      }
    });

    it('Binning', () => {
      const h = binning(data, satu);
      expect(
        pilih(h.kelompok, 'kelompok', 'transaksi', 'persen_transaksi', 'persen_pinjaman'),
      ).toEqual([
        ['≤ 1 juta', 2227, 34.82, 6.6],
        ['1–5 juta', 2927, 45.77, 36.73],
        ['5–10 juta', 1038, 16.23, 43.05],
        ['> 10 juta', 203, 3.17, 13.61],
      ]);
      expect(h.total_menunggak).toBe(75);
      expect(h.lama_telat).toEqual([
        { kelompok: '1–30 hari', gadai: 30 },
        { kelompok: '31–60 hari', gadai: 20 },
        { kelompok: '> 60 hari', gadai: 25 },
      ]);
    });

    it('Wilayah', () => {
      const h = wilayah(data, satu);
      expect([h.porsi_ditampilkan_persen, h.rata_menunggak_persen, h.rata_dilelang_persen]).toEqual(
        [95.03, 12.18, 6.97],
      );
      expect(
        pilih(
          h.kecamatan,
          'kecamatan',
          'anggota',
          'transaksi',
          'persen_transaksi',
          'persen_menunggak',
          'persen_dilelang',
        ),
      ).toEqual([
        ['Mejayan', 157, 2675, 41.83, 12.32, 6.88],
        ['Wonoasri', 68, 1259, 19.69, 14.66, 7.09],
        ['Pilangkenceng', 50, 975, 15.25, 13.48, 8.92],
        ['Saradan', 26, 383, 5.99, 5.56, 8.36],
        ['Gemarang', 19, 329, 5.14, 10.81, 3.42],
        ['Kare', 12, 275, 4.3, 8.33, 6.37],
        ['Balerejo', 11, 181, 2.83, 7.69, 3.57],
      ]);
    });

    it('snapshot 31 Okt = status gadai_aktif dan jatuh_tempo di data', () => {
      const aktif = bacaCsv(DIR_CSV, 'TransaksiGadai').filter((r) => r.status === 'gadai_aktif');
      const hitungan = gadaiAktifPada(data.transaksi, data.pembayaran, satu);
      const tempo = (arr) => Object.fromEntries(arr.map(([k, t]) => [k, t]));
      expect(tempo(hitungan.map((t) => [t.kode, t.jatuhTempo.toISOString().slice(0, 10)]))).toEqual(
        tempo(aktif.map((r) => [r.kode, r.jatuh_tempo])),
      );
    });
  },
);
