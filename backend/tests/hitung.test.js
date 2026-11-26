import { describe, it, expect } from 'vitest';
import {
  taksiran,
  pinjamanMaks,
  pinjamanMin,
  bungaBulanan,
  pinjamanDisarankan,
  jatuhTempo,
  biayaTebus,
  bulanTertunggak,
} from '../src/utils/hitung.js';

const tgl = (s) => new Date(`${s}T00:00:00Z`);
const iso = (d) => d.toISOString().slice(0, 10);

describe('BR-01 taksiran & rentang pinjaman', () => {
  it('taksiran = acuan × jumlah', () => expect(taksiran(5_000_000, 1)).toBe(5_000_000));
  it('jumlah desimal (emas 2,5 g) dibulatkan ke bawah', () =>
    expect(taksiran(1_234_567, 2.5)).toBe(3_086_417));
  it('maks = taksiran × 80% bulat ke bawah', () =>
    expect(pinjamanMaks(4_375_001, 80)).toBe(3_500_000));
  it('min = 90% × maks bulat ke atas, tanpa galat pecahan', () => {
    expect(pinjamanMin(4_400_000, 0.9)).toBe(3_960_000);
    expect(pinjamanMin(3_500_001, 0.9)).toBe(3_150_001);
  });
});

describe('BR-02 bunga', () => {
  it('Rp3.500.000 → Rp70.000 per bulan', () => expect(bungaBulanan(3_500_000, 2)).toBe(70_000));
  it('"8%" = akumulasi 4 bulan', () => expect(bungaBulanan(3_500_000, 2) * 4).toBe(280_000));
  it('mengikuti persen yang dikirim', () => expect(bungaBulanan(3_500_000, 2.5)).toBe(87_500));
});

describe('BR-03 jatuh tempo', () => {
  it('10 Nov → 10 Des', () => expect(iso(jatuhTempo(tgl('2026-11-10')))).toBe('2026-12-10'));
  it('31 Jan → 28 Feb (bukan kabisat)', () =>
    expect(iso(jatuhTempo(tgl('2027-01-31')))).toBe('2027-02-28'));
  it('31 Jan → 29 Feb (kabisat)', () =>
    expect(iso(jatuhTempo(tgl('2028-01-31')))).toBe('2028-02-29'));
  it('berikutnya = gadai + (terbayar + 1), dari tanggal gadai bukan jatuh tempo sebelumnya', () =>
    expect(iso(jatuhTempo(tgl('2027-01-31'), 2))).toBe('2027-04-30'));
  it('melewati tahun: 15 Des + 1 → 15 Jan', () =>
    expect(iso(jatuhTempo(tgl('2026-12-15')))).toBe('2027-01-15'));
});

describe('BR-05 biaya tebus', () => {
  const dasar = { pinjaman: 3_500_000, bungaPersen: 2, tanggalGadai: tgl('2026-11-10') };
  it('tebus bulan pertama Rp3.570.000 (tanpa pro-rata, hari yang sama)', () =>
    expect(biayaTebus({ ...dasar, hari: tgl('2026-11-10') })).toEqual({
      bulan_tertunggak: 1,
      biaya: 3_570_000,
    }));
  it('tepat di hari jatuh tempo masih bulan pertama', () =>
    expect(biayaTebus({ ...dasar, hari: tgl('2026-12-10') }).biaya).toBe(3_570_000));
  it('0 bulan tertunggak (bunga bulan berjalan sudah dibayar) → pokok saja', () =>
    expect(biayaTebus({ ...dasar, hari: tgl('2026-11-20'), bulanTerbayar: 1 })).toEqual({
      bulan_tertunggak: 0,
      biaya: 3_500_000,
    }));
  it('bayar di muka 2 bulan tidak membuat biaya < pokok', () =>
    expect(biayaTebus({ ...dasar, hari: tgl('2026-11-20'), bulanTerbayar: 2 }).biaya).toBe(
      3_500_000,
    ));
  it('4 bulan tertunggak → pokok + 4 × bunga', () =>
    expect(biayaTebus({ ...dasar, hari: tgl('2027-03-10') })).toEqual({
      bulan_tertunggak: 4,
      biaya: 3_780_000,
    }));
});

describe('FR-18 bulan tertunggak', () => {
  const gadai = tgl('2026-11-10');
  it('sebelum dan tepat di hari jatuh tempo → 0', () => {
    expect(bulanTertunggak(gadai, 0, tgl('2026-11-25'))).toBe(0);
    expect(bulanTertunggak(gadai, 0, tgl('2026-12-10'))).toBe(0);
  });
  it('sehari lewat jatuh tempo → 1; empat bulan lewat → 4', () => {
    expect(bulanTertunggak(gadai, 0, tgl('2026-12-11'))).toBe(1);
    expect(bulanTertunggak(gadai, 0, tgl('2027-03-11'))).toBe(4);
  });
  it('bulan yang sudah dibayar dikurangi, bayar di muka tidak negatif', () => {
    expect(bulanTertunggak(gadai, 2, tgl('2027-03-11'))).toBe(2);
    expect(bulanTertunggak(gadai, 5, tgl('2027-03-11'))).toBe(0);
  });
  it('akhir bulan: 31 Jan → jatuh tempo 28 Feb, 1 Mar sudah tertunggak', () =>
    expect(bulanTertunggak(tgl('2027-01-31'), 0, tgl('2027-03-01'))).toBe(1));
});

describe('BR-31 pinjaman disarankan per grade', () => {
  it('A 100%, B 85%, C 70% × 80%', () => {
    expect(pinjamanDisarankan(5_000_000, 1, 1, 80)).toBe(4_000_000);
    expect(pinjamanDisarankan(5_000_000, 1, 0.85, 80)).toBe(3_400_000);
    expect(pinjamanDisarankan(5_000_001, 1, 0.7, 80)).toBe(2_800_000);
  });
});
