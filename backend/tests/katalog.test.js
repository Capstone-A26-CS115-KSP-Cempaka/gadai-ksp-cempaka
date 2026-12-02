/**
 * Tes katalog dan estimasi pinjaman (FR-04, FR-07, BR-01, BR-29).
 * Penanggung jawab: Hafizh. Prisma diganti tiruan; angka contoh dari kasus uji BR-01.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  jenisBarang: { findMany: vi.fn(), aggregate: vi.fn() },
  merekBarang: { findUnique: vi.fn() },
  modelBarang: { findFirst: vi.fn() },
  parameterGadai: { findMany: vi.fn() },
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { hitungEstimasi, pilihBarisTahun, tahunDiterima } =
  await import('../src/modules/katalog/katalog.service.js');

const app = createApp();
const token = `Bearer ${jwt.sign({ id: 3, peran: 'anggota', status_akun: 'aktif' }, env.jwtSecret)}`;
const estimasi = (query) =>
  request(app).get('/api/v1/katalog/estimasi').query(query).set('Authorization', token);

const ATURAN = { persen: 80, bungaPersen: 2, faktorMin: 0.9 };

beforeEach(() => {
  vi.clearAllMocks();
  db.parameterGadai.findMany.mockResolvedValue([
    { kunci: 'bunga_persen', nilai: '2' },
    { kunci: 'faktor_pinjaman_min', nilai: '0.9' },
    { kunci: 'masa_gadai_bulan', nilai: '4' },
    { kunci: 'batas_kedatangan_hari', nilai: '7' },
    { kunci: 'batas_lelang_bulan', nilai: '4' },
  ]);
  db.merekBarang.findUnique.mockResolvedValue({
    nilai_acuan: 5_500_000n,
    aktif: true,
    jenis_barang: { aktif: true, satuan: 'unit', persen_pinjaman_maks: '80' },
  });
});

describe('hitungEstimasi (BR-01)', () => {
  it('laptop Asus: maks 4.400.000, min 3.960.000 (tanpa galat pecahan)', () => {
    expect(hitungEstimasi({ nilaiAcuan: 5_500_000, jumlah: 1, ...ATURAN })).toEqual({
      taksiran: 5_500_000,
      pinjaman_maks: 4_400_000,
      pinjaman_min: 3_960_000,
      estimasi_bunga: 88_000,
    });
  });

  it('cincin emas 2,5 gram, 85%', () => {
    const hasil = hitungEstimasi({ nilaiAcuan: 980_000, jumlah: 2.5, ...ATURAN, persen: 85 });
    expect(hasil).toMatchObject({
      taksiran: 2_450_000,
      pinjaman_maks: 2_082_500,
      pinjaman_min: 1_874_250,
    });
  });

  it('contoh kontrak API: acuan 1.800.000 → 1.440.000 / 1.296.000 / bunga 28.800', () => {
    expect(hitungEstimasi({ nilaiAcuan: 1_800_000, jumlah: 1, ...ATURAN })).toEqual({
      taksiran: 1_800_000,
      pinjaman_maks: 1_440_000,
      pinjaman_min: 1_296_000,
      estimasi_bunga: 28_800,
    });
  });

  it('maks dibulatkan ke bawah, min dibulatkan ke atas', () => {
    const hasil = hitungEstimasi({ nilaiAcuan: 333_333, jumlah: 1, ...ATURAN, persen: 75 });
    expect(hasil.pinjaman_maks).toBe(249_999); // 249.999,75
    expect(hasil.pinjaman_min).toBe(225_000); // 224.999,1
  });

  it('barang mahal dalam jumlah besar tetap tepat', () => {
    const hasil = hitungEstimasi({ nilaiAcuan: 16_000_000, jumlah: 1000, ...ATURAN });
    expect(hasil.pinjaman_maks).toBe(12_800_000_000);
  });
});

describe('pilihBarisTahun', () => {
  const baris = [
    { tahun: 2020, nilai_acuan: 1_800_000, aktif: true },
    { tahun: 2022, nilai_acuan: 2_400_000, aktif: true },
  ];
  it('tahun ada → tepat', () =>
    expect(pilihBarisTahun(baris, 2022)).toMatchObject({ sumber: 'tepat' }));
  it('tahun kosong → tahun terdekat di bawahnya', () =>
    expect(pilihBarisTahun(baris, 2021)).toMatchObject({
      sumber: 'tahun_terdekat',
      baris: { tahun: 2020 },
    }));
  it('lebih tua dari semua baris → null', () => expect(pilihBarisTahun(baris, 2019)).toBeNull());
  it('tahun kosong tidak mewarisi baris nonaktif (tidak diterima)', () => {
    const campur = [...baris, { tahun: 2021, nilai_acuan: 500_000, aktif: false }];
    expect(pilihBarisTahun(campur, 2022)).toMatchObject({ sumber: 'tepat' });
    expect(pilihBarisTahun(campur, 2021)).toMatchObject({ baris: { aktif: false } });
    expect(pilihBarisTahun(campur, 2023)).toMatchObject({ baris: { tahun: 2022 } });
    expect(pilihBarisTahun(baris.slice(0, 1), 2021)).toMatchObject({ baris: { tahun: 2020 } });
    expect(pilihBarisTahun([campur[2]], 2022)).toBeNull();
  });
});

describe('tahunDiterima', () => {
  const baris = (...isi) => isi.map(([tahun, aktif]) => ({ tahun, nilai_acuan: 1, aktif }));

  it('tahun setelah daftar ikut diterima, tahun sebelum daftar tidak', () =>
    expect(tahunDiterima(baris([2023, true], [2024, true]), 7, 2026)).toEqual([
      2026, 2025, 2024, 2023,
    ]));
  it('dibatasi umur jenis barang', () =>
    expect(tahunDiterima(baris([2010, true]), 2, 2026)).toEqual([2026, 2025, 2024]));
  it('tahun nonaktif di tengah dilewati', () =>
    expect(tahunDiterima(baris([2023, true], [2024, false]), null, 2026)).toEqual([
      2026, 2025, 2023,
    ]));
  it('semua nonaktif atau tanpa baris → kosong', () => {
    expect(tahunDiterima(baris([2018, false], [2019, false]), null, 2026)).toEqual([]);
    expect(tahunDiterima([], 7, 2026)).toEqual([]);
  });
});

describe('GET /katalog/estimasi', () => {
  it('tanpa token → 401', async () => {
    const res = await request(app).get('/api/v1/katalog/estimasi?merek_id=1&jumlah=1');
    expect(res.status).toBe(401);
  });

  it('merek wajib → 400', async () => {
    const res = await estimasi({ jumlah: 1 });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('merek_id');
  });

  it('tanpa model → nilai cadangan merek', async () => {
    const res = await estimasi({ merek_id: 2, jumlah: 1 });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      nilai_acuan: 5_500_000,
      sumber_acuan: 'merek',
      taksiran: 5_500_000,
      pinjaman_maks: 4_400_000,
      pinjaman_min: 3_960_000,
      estimasi_bunga: 88_000,
    });
  });

  it('merek punya model tetapi model tidak dipilih → 400', async () => {
    const merek = await db.merekBarang.findUnique();
    db.merekBarang.findUnique.mockResolvedValue({ ...merek, _count: { model: 3 } });
    const res = await estimasi({ merek_id: 2, tahun: 2022, jumlah: 1 });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('model_id');
  });

  it('model tanpa daftar harga → 422, tidak memakai nilai merek', async () => {
    db.modelBarang.findFirst.mockResolvedValue({ nama: 'X', nilai_acuan: [] });
    const res = await estimasi({ merek_id: 2, model_id: 40, tahun: 2022, jumlah: 1 });
    expect(res.status).toBe(422);
  });

  it('model + tahun ada di tabel → tepat', async () => {
    db.modelBarang.findFirst.mockResolvedValue({
      nilai_acuan: [{ tahun: 2020, nilai_acuan: 1_800_000n, aktif: true }],
    });
    const res = await estimasi({ merek_id: 12, model_id: 40, tahun: 2020, jumlah: 1 });
    expect(res.body).toMatchObject({ sumber_acuan: 'tepat', pinjaman_maks: 1_440_000 });
  });

  it('baris tahun nonaktif (tidak diterima) → 422 (BR-29)', async () => {
    db.modelBarang.findFirst.mockResolvedValue({
      nilai_acuan: [{ tahun: 2015, nilai_acuan: 500_000n, aktif: false }],
    });
    const res = await estimasi({ merek_id: 12, model_id: 40, tahun: 2015, jumlah: 1 });
    expect(res.status).toBe(422);
    expect(res.body.error).toMatchObject({ code: 'VALIDASI_GAGAL', details: [{ field: 'tahun' }] });
  });

  it('tahun lebih tua dari semua baris → 422, tidak memakai nilai merek', async () => {
    db.modelBarang.findFirst.mockResolvedValue({
      nilai_acuan: [{ tahun: 2020, nilai_acuan: 1_800_000n, aktif: true }],
    });
    const res = await estimasi({ merek_id: 12, model_id: 40, tahun: 2018, jumlah: 1 });
    expect(res.status).toBe(422);
    expect(res.body.error.details[0].message).toMatch(/belum ada di tabel/);
  });

  describe('batas umur jenis barang (BR-29)', () => {
    const tahunIni = new Date(Date.now() + 7 * 3600 * 1000).getUTCFullYear();
    beforeEach(() => {
      db.merekBarang.findUnique.mockResolvedValue({
        nilai_acuan: 5_500_000n,
        aktif: true,
        jenis_barang: {
          aktif: true,
          satuan: 'unit',
          persen_pinjaman_maks: '80',
          batas_umur_tahun: 7,
        },
      });
    });

    it('lebih tua dari batas → 422, juga untuk nilai merek', async () => {
      const res = await estimasi({ merek_id: 2, tahun: tahunIni - 8, jumlah: 1 });
      expect(res.status).toBe(422);
      expect(res.body.error.details[0]).toMatchObject({
        field: 'tahun',
        message: 'Barang ini hanya diterima maksimal 7 tahun.',
      });
    });

    it('tepat di batas → diterima', async () => {
      const res = await estimasi({ merek_id: 2, tahun: tahunIni - 7, jumlah: 1 });
      expect(res.status).toBe(200);
      expect(res.body.sumber_acuan).toBe('merek');
    });

    it('jenis tanpa batas umur → tidak dibatasi', async () => {
      db.merekBarang.findUnique.mockResolvedValue({
        nilai_acuan: 3_500_000n,
        aktif: true,
        jenis_barang: {
          aktif: true,
          satuan: 'unit',
          persen_pinjaman_maks: '70',
          batas_umur_tahun: null,
        },
      });
      expect((await estimasi({ merek_id: 2, tahun: 1995, jumlah: 1 })).status).toBe(200);
    });
  });

  it('tahun setelah tahun ini → 400', async () => {
    const res = await estimasi({ merek_id: 2, tahun: new Date().getFullYear() + 1, jumlah: 1 });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('tahun');
  });

  it('barang satuan unit dengan jumlah desimal → 400', async () => {
    const res = await estimasi({ merek_id: 2, jumlah: 1.5 });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('jumlah');
  });

  it('parameter gadai belum diisi → 500 dengan pesan jelas', async () => {
    db.parameterGadai.findMany.mockResolvedValue([]);
    const res = await estimasi({ merek_id: 2, jumlah: 1 });
    expect(res.status).toBe(500);
    expect(res.body.error.code).toBe('KESALAHAN_SERVER');
  });

  it('merek nonaktif → 404', async () => {
    db.merekBarang.findUnique.mockResolvedValue(null);
    expect((await estimasi({ merek_id: 99, jumlah: 1 })).status).toBe(404);
  });
});

describe('GET /katalog/ketentuan', () => {
  it('publik tanpa token: bunga, masa gadai, dan persen tertinggi dari parameter', async () => {
    db.jenisBarang.aggregate.mockResolvedValue({
      _max: { persen_pinjaman_maks: '85' },
      _count: { _all: 9 },
    });
    const res = await request(app).get('/api/v1/katalog/ketentuan');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      bunga_persen: 2,
      masa_gadai_bulan: 4,
      batas_kedatangan_hari: 7,
      batas_lelang_bulan: 4,
      persen_maks_tertinggi: 85,
      jumlah_jenis: 9,
    });
    expect(db.jenisBarang.aggregate.mock.calls[0][0].where).toEqual({ aktif: true });
    // jalur lain tetap wajib masuk
    expect((await request(app).get('/api/v1/katalog/jenis-barang')).status).toBe(401);
  });
});

describe('GET /katalog/jenis-barang', () => {
  it('nilai BigInt dan Decimal dikirim sebagai angka, plus ketentuan umum', async () => {
    db.jenisBarang.findMany.mockResolvedValue([
      {
        id: 1,
        nama: 'Laptop',
        persen_pinjaman_maks: { toJSON: () => '80', toString: () => '80' }, // mirip Prisma Decimal
        merek: [{ id: 2, nama: 'Asus', nilai_acuan: 5_500_000n, model: [] }],
      },
    ]);
    const res = await request(app).get('/api/v1/katalog/jenis-barang').set('Authorization', token);
    expect(res.status).toBe(200);
    expect(res.body.jenis_barang[0].persen_pinjaman_maks).toBe(80);
    expect(res.body.jenis_barang[0].merek[0].nilai_acuan).toBe(5_500_000);
    expect(res.body.ketentuan).toEqual({ bunga_persen: 2, masa_gadai_bulan: 4 });
    // Merek tanpa model: 5.500.000 × 80% = 4.400.000, min × 0,9 (BR-01).
    expect(res.body.jenis_barang[0].merek[0].kisaran).toEqual({
      pinjaman_min: 3_960_000,
      pinjaman_maks: 4_400_000,
    });
  });

  it('baris nonaktif tidak dikirim, tahun_diterima dihitung server', async () => {
    const tahunIni = new Date(Date.now() + 7 * 3600 * 1000).getUTCFullYear();
    const model = {
      id: 9,
      nilai_acuan: [
        { tahun: tahunIni - 1, nilai_acuan: 200n, aktif: true },
        { tahun: tahunIni - 2, nilai_acuan: 100n, aktif: false },
      ],
    };
    db.jenisBarang.findMany.mockResolvedValue([
      {
        id: 1,
        persen_pinjaman_maks: '80',
        batas_umur_tahun: 7,
        merek: [{ id: 2, nilai_acuan: 1n, model: [model] }],
      },
    ]);
    const res = await request(app).get('/api/v1/katalog/jenis-barang').set('Authorization', token);
    expect(res.body.jenis_barang[0].merek[0].model[0]).toEqual({
      id: 9,
      nilai_acuan: [{ tahun: tahunIni - 1, nilai_acuan: 200 }],
      tahun_diterima: [tahunIni, tahunIni - 1],
      // Dua tahun diterima sama-sama memakai baris 200 → 160 × 0,9 = 144 sampai 160.
      kisaran: { pinjaman_min: 144, pinjaman_maks: 160 },
    });
  });

  it('kisaran model dari nilai termurah dan termahal; tidak diterima → null', async () => {
    const tahunIni = new Date(Date.now() + 7 * 3600 * 1000).getUTCFullYear();
    db.jenisBarang.findMany.mockResolvedValue([
      {
        id: 1,
        persen_pinjaman_maks: '80',
        batas_umur_tahun: null,
        merek: [
          {
            id: 2,
            nilai_acuan: null,
            model: [
              {
                id: 9,
                nilai_acuan: [
                  { tahun: tahunIni, nilai_acuan: 5_000_000n, aktif: true },
                  { tahun: tahunIni - 1, nilai_acuan: 4_000_000n, aktif: true },
                ],
              },
              { id: 10, nilai_acuan: [{ tahun: tahunIni, nilai_acuan: 1n, aktif: false }] },
            ],
          },
        ],
      },
    ]);
    const res = await request(app).get('/api/v1/katalog/jenis-barang').set('Authorization', token);
    const [m9, m10] = res.body.jenis_barang[0].merek[0].model;
    // min: 4.000.000 × 80% × 0,9 = 2.880.000; maks: 5.000.000 × 80% = 4.000.000.
    expect(m9.kisaran).toEqual({ pinjaman_min: 2_880_000, pinjaman_maks: 4_000_000 });
    expect(m10.kisaran).toBeNull();
    expect(res.body.jenis_barang[0].merek[0].kisaran).toBeUndefined();
  });
});
