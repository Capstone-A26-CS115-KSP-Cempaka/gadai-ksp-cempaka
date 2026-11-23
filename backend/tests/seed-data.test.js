/**
 * Tes isi data seed: katalog harus identik dengan daftar barang koperasi (FR-04).
 * Penanggung jawab: Hafizh.
 */
import { describe, it, expect } from 'vitest';
import { AKUN_DEMO, JENIS_BARANG, PARAMETER_GADAI } from '../prisma/seed-data.js';

const nilai = (jenis, merek) =>
  new Map(JENIS_BARANG.find((j) => j.nama === jenis).merek).get(merek);

describe('katalog seed', () => {
  it('10 jenis dan 54 merek', () => {
    expect(JENIS_BARANG).toHaveLength(10);
    expect(JENIS_BARANG.flatMap((j) => j.merek)).toHaveLength(54);
  });

  it('nama jenis unik dan nama merek unik di dalam satu jenis', () => {
    expect(new Set(JENIS_BARANG.map((j) => j.nama)).size).toBe(10);
    for (const j of JENIS_BARANG) {
      expect(new Set(j.merek.map(([nama]) => nama)).size).toBe(j.merek.length);
    }
  });

  it('persentase per jenis sesuai daftar barang', () => {
    const persen = Object.fromEntries(JENIS_BARANG.map((j) => [j.nama, j.persen]));
    expect(persen).toEqual({
      Laptop: 80,
      Smartphone: 80,
      Motor: 80,
      Sepeda: 75,
      TV: 70,
      Kulkas: 70,
      'Kompor Gas': 70,
      'Kipas Angin / AC': 70,
      'Rice Cooker': 70,
      'Perhiasan Emas': 85,
    });
  });

  it('nilai acuan contoh perhitungan dan merek yang muncul di beberapa jenis', () => {
    expect(nilai('Laptop', 'Asus')).toBe(5_500_000);
    expect(nilai('Perhiasan Emas', 'Cincin')).toBe(980_000);
    expect(nilai('Smartphone', 'Samsung')).toBe(5_000_000);
    expect(nilai('Kulkas', 'Samsung')).toBe(3_500_000);
    expect(nilai('Motor', 'Honda')).toBe(11_000_000);
    expect(nilai('Motor', 'Yamaha')).toBe(9_000_000);
  });

  it('batas umur per jenis sesuai daftar model koperasi', () => {
    const batas = Object.fromEntries(JENIS_BARANG.map((j) => [j.nama, j.batasUmur]));
    expect(batas).toEqual({
      Laptop: 7,
      Smartphone: 5,
      Motor: 15,
      Sepeda: null,
      TV: 8,
      Kulkas: null,
      'Kompor Gas': 5,
      'Kipas Angin / AC': 5,
      'Rice Cooker': 5,
      'Perhiasan Emas': null,
    });
  });

  it('hanya Perhiasan Emas yang per gram dan tanpa tahun', () => {
    for (const j of JENIS_BARANG) {
      const emas = j.nama === 'Perhiasan Emas';
      expect(j.satuan).toBe(emas ? 'gram' : 'unit');
      expect(j.pakaiTahun).toBe(!emas);
      expect(j.dokumen.length).toBeGreaterThan(0);
    }
  });
});

describe('parameter dan akun demo', () => {
  it('11 parameter ketentuan gadai', () => {
    expect(Object.keys(PARAMETER_GADAI)).toHaveLength(11);
    expect(PARAMETER_GADAI.bunga_persen).toBe('2');
    expect(PARAMETER_GADAI.faktor_pinjaman_min).toBe('0.9');
  });

  it('2 pengurus, 1 pemilik, 3 anggota fiktif tanpa kata sandi tertulis', () => {
    const jumlah = (peran) => AKUN_DEMO.filter((a) => a.peran === peran).length;
    expect([jumlah('pengurus'), jumlah('pemilik'), jumlah('anggota')]).toEqual([2, 1, 3]);
    expect(JSON.stringify(AKUN_DEMO)).not.toMatch(/password/i);
    for (const { anggota } of AKUN_DEMO.filter((a) => a.anggota)) {
      expect(anggota.nik).toMatch(/^\d{16}$/);
      expect(anggota.nama).toContain('CONTOH');
    }
  });
});
