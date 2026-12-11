import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const tabel = () => ({
  findMany: vi.fn(),
  findUnique: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
  count: vi.fn().mockResolvedValue(0),
});
const db = vi.hoisted(() => ({}));
vi.mock('../src/lib/prisma.js', () => ({
  prisma: new Proxy(db, {
    get: (t, k) => (k === '$transaction' ? (fn) => fn(db) : t[k]),
  }),
}));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');

const app = createApp();
const token = (peran = 'pengurus') =>
  `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const kirim = (method, url, body, peran) =>
  request(app)[method](`/api/v1/master-data${url}`).set('Authorization', token(peran)).send(body);

beforeEach(() => {
  for (const t of [
    'jenisBarang',
    'transaksiGadai',
    'merekBarang',
    'modelBarang',
    'nilaiAcuanModel',
    'pengajuanGadai',
    'riwayatNilaiAcuan',
  ]) {
    db[t] = tabel();
  }
});

describe('hak akses', () => {
  it('tanpa token → 401', async () => {
    const res = await request(app).get('/api/v1/master-data/merek');
    expect(res.status).toBe(401);
  });
  it('peran anggota → 403', async () => {
    const res = await kirim('get', '/merek', undefined, 'anggota');
    expect(res.status).toBe(403);
  });
  it('pemilik boleh melihat daftar tanpa sumber harga (PRD 2.1)', async () => {
    db.modelBarang.findMany.mockResolvedValue([
      {
        id: 1,
        nama: 'VivoBook 14',
        nilai_acuan: [{ id: 3, tahun: 2024, nilai_acuan: 6000000n, sumber_harga: 'Toko A' }],
      },
    ]);
    const res = await kirim('get', '/model', undefined, 'pemilik');
    expect(res.status).toBe(200);
    expect(res.body.data[0].nilai_acuan[0]).toMatchObject({ tahun: 2024, nilai_acuan: 6000000 });
    expect(res.body.data[0].nilai_acuan[0]).not.toHaveProperty('sumber_harga');
  });
  it('pemilik tidak boleh melihat riwayat harga atau mengubah data → 403', async () => {
    const riwayat = await kirim(
      'get',
      '/riwayat-harga?entitas=merek&entitas_id=1',
      undefined,
      'pemilik',
    );
    expect(riwayat.status).toBe(403);
    expect((await kirim('post', '/merek', { nama: 'X' }, 'pemilik')).status).toBe(403);
    expect((await kirim('put', '/merek/1', { nama: 'X' }, 'pemilik')).status).toBe(403);
    expect((await kirim('delete', '/merek/1', undefined, 'pemilik')).status).toBe(403);
  });
  it('pengurus tetap bisa membuka riwayat harga', async () => {
    db.riwayatNilaiAcuan.findMany.mockResolvedValue([]);
    const res = await kirim('get', '/riwayat-harga?entitas=merek&entitas_id=1');
    expect(res.status).toBe(200);
  });
  it('entitas tidak dikenal → 400', async () => {
    const res = await kirim('get', '/varian');
    expect(res.status).toBe(400);
  });
});

describe('daftar & tambah', () => {
  it('daftar merek memfilter jenis dan mengubah BigInt ke angka', async () => {
    db.merekBarang.findMany.mockResolvedValue([{ id: 1, nama: 'Asus', nilai_acuan: 5000000n }]);
    const res = await kirim('get', '/merek?jenis_barang_id=2');
    expect(res.status).toBe(200);
    expect(res.body.data[0].nilai_acuan).toBe(5000000);
    expect(db.merekBarang.findMany.mock.calls[0][0].where).toEqual({ jenis_barang_id: 2 });
  });
  it('daftar model menyertakan baris tahun dengan harga berupa angka', async () => {
    db.modelBarang.findMany.mockResolvedValue([
      {
        id: 1,
        nama: 'VivoBook 14',
        nilai_acuan: [
          { id: 3, tahun: 2024, nilai_acuan: 6000000n, aktif: true },
          { id: 4, tahun: 2015, nilai_acuan: 900000n, aktif: false },
        ],
      },
    ]);
    const res = await kirim('get', '/model?merek_id=1');
    expect(res.status).toBe(200);
    expect(res.body.data[0].nilai_acuan[0].nilai_acuan).toBe(6000000);
    // kontrak lama: status_terima diturunkan dari aktif
    expect(res.body.data[0].nilai_acuan.map((t) => t.status_terima)).toEqual([
      'diterima',
      'tidak_diterima',
    ]);
  });
  it('tambah tahun tanpa status_terima → tersimpan aktif bawaan', async () => {
    db.nilaiAcuanModel.create.mockResolvedValue({
      id: 5,
      tahun: 2022,
      nilai_acuan: 1n,
      aktif: true,
    });
    const res = await kirim('post', '/nilai-acuan', { model_id: 1, tahun: 2022, nilai_acuan: 1 });
    expect(res.status).toBe(201);
    expect(db.nilaiAcuanModel.create.mock.calls[0][0].data).not.toHaveProperty('status_terima');
  });
  it('status_terima lama "tidak_diterima" → disimpan sebagai aktif = false', async () => {
    db.nilaiAcuanModel.create.mockResolvedValue({
      id: 5,
      tahun: 2022,
      nilai_acuan: 1n,
      aktif: false,
    });
    const res = await kirim('post', '/nilai-acuan', {
      model_id: 1,
      tahun: 2022,
      nilai_acuan: 1,
      status_terima: 'tidak_diterima',
    });
    expect(res.status).toBe(201);
    const data = db.nilaiAcuanModel.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ aktif: false });
    expect(data).not.toHaveProperty('status_terima');
    expect(res.body.data.status_terima).toBe('tidak_diterima');
  });
  it('status_terima di luar daftar → 400', async () => {
    const res = await kirim('post', '/nilai-acuan', {
      model_id: 1,
      tahun: 2022,
      nilai_acuan: 1,
      status_terima: 'acc',
    });
    expect(res.status).toBe(400);
  });
  it('tambah model duplikat → 409', async () => {
    db.modelBarang.create.mockRejectedValue(Object.assign(new Error('dup'), { code: 'P2002' }));
    const res = await kirim('post', '/model', { merek_id: 1, nama: 'VivoBook 14' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('KONFLIK');
  });
});

describe('ubah harga (FR-04a)', () => {
  beforeEach(() => {
    db.nilaiAcuanModel.findUnique.mockResolvedValue({ id: 3, nilai_acuan: 5000000n });
    db.nilaiAcuanModel.update.mockResolvedValue({ id: 3, nilai_acuan: 5500000n });
  });
  it('harga berubah tanpa alasan → 400 dan tidak menyimpan', async () => {
    const res = await kirim('put', '/nilai-acuan/3', { nilai_acuan: 5500000 });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('alasan');
    expect(db.nilaiAcuanModel.update).not.toHaveBeenCalled();
  });
  it('harga berubah dengan alasan → riwayat dicatat', async () => {
    const res = await kirim('put', '/nilai-acuan/3', {
      nilai_acuan: 5500000,
      alasan: 'Harga pasar naik',
    });
    expect(res.status).toBe(200);
    expect(db.riwayatNilaiAcuan.create).toHaveBeenCalledWith({
      data: {
        nilai_acuan_model_id: 3,
        nilai_lama: 5000000n,
        nilai_baru: 5500000n,
        alasan: 'Harga pasar naik',
        diubah_oleh: 7,
      },
    });
  });
  it('harga sama → tidak butuh alasan, tidak ada riwayat', async () => {
    const res = await kirim('put', '/nilai-acuan/3', { nilai_acuan: 5000000, aktif: false });
    expect(res.status).toBe(200);
    expect(db.riwayatNilaiAcuan.create).not.toHaveBeenCalled();
  });
  it('baris tidak ada → 404', async () => {
    db.nilaiAcuanModel.findUnique.mockResolvedValue(null);
    const res = await kirim('put', '/nilai-acuan/9', { aktif: false });
    expect(res.status).toBe(404);
  });
});

describe('hapus', () => {
  it('merek yang sudah punya model → 409 "nonaktifkan saja"', async () => {
    db.merekBarang.findUnique.mockResolvedValue({ id: 1 });
    db.modelBarang.count.mockResolvedValue(2);
    const res = await kirim('delete', '/merek/1');
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('Data sudah dipakai, nonaktifkan saja.');
    expect(db.merekBarang.delete).not.toHaveBeenCalled();
  });
  it('baris tahun yang belum dipakai → terhapus', async () => {
    db.nilaiAcuanModel.findUnique.mockResolvedValue({ id: 3 });
    const res = await kirim('delete', '/nilai-acuan/3');
    expect(res.status).toBe(200);
    expect(db.nilaiAcuanModel.delete).toHaveBeenCalledWith({ where: { id: 3 } });
  });
  it('baris tahun yang sudah punya riwayat harga → 409', async () => {
    db.nilaiAcuanModel.findUnique.mockResolvedValue({ id: 3 });
    db.riwayatNilaiAcuan.count.mockResolvedValue(1);
    const res = await kirim('delete', '/nilai-acuan/3');
    expect(res.status).toBe(409);
    expect(db.nilaiAcuanModel.delete).not.toHaveBeenCalled();
    expect(db.riwayatNilaiAcuan.count).toHaveBeenCalledWith({ where: { nilai_acuan_model_id: 3 } });
  });
  it('tambah tahun setelah tahun berjalan → 400', async () => {
    const res = await kirim('post', '/nilai-acuan', {
      model_id: 1,
      tahun: new Date().getFullYear() + 1,
      nilai_acuan: 1,
      status_terima: 'diterima',
    });
    expect(res.status).toBe(400);
  });
});

describe('riwayat harga (FR-04b)', () => {
  it('mengembalikan username pengubah dan angka', async () => {
    db.riwayatNilaiAcuan.findMany.mockResolvedValue([
      { id: 1, nilai_lama: 1n, nilai_baru: 2n, alasan: 'x', pengubah: { username: 'pengurus01' } },
    ]);
    const res = await kirim('get', '/riwayat-harga?entitas=merek&entitas_id=1');
    expect(res.status).toBe(200);
    expect(db.riwayatNilaiAcuan.findMany.mock.calls[0][0].where).toEqual({ merek_id: 1 });
    expect(res.body.data[0]).toMatchObject({
      entitas: 'merek',
      entitas_id: 1,
      nilai_lama: 1,
      nilai_baru: 2,
      diubah_oleh: 'pengurus01',
    });
  });
  it('riwayat baris tahun memakai rujukan nilai_acuan_model_id', async () => {
    db.riwayatNilaiAcuan.findMany.mockResolvedValue([]);
    const res = await kirim('get', '/riwayat-harga?entitas=model_tahun&entitas_id=3');
    expect(res.status).toBe(200);
    expect(db.riwayatNilaiAcuan.findMany.mock.calls[0][0].where).toEqual({
      nilai_acuan_model_id: 3,
    });
  });
});

describe('jenis barang', () => {
  const baru = {
    nama: 'Kamera',
    satuan: 'unit',
    persen_pinjaman_maks: 75,
    dokumen_wajib: 'Kartu garansi atau nota',
    pakai_tahun: true,
    batas_umur_tahun: 5,
  };
  it('daftar mengubah persen Decimal ke angka', async () => {
    db.jenisBarang.findMany.mockResolvedValue([
      { id: 1, nama: 'Laptop', persen_pinjaman_maks: '80.00' },
    ]);
    const res = await kirim('get', '/jenis');
    expect(res.status).toBe(200);
    expect(res.body.data[0].persen_pinjaman_maks).toBe(80);
  });
  it('tambah jenis → 201', async () => {
    db.jenisBarang.create.mockResolvedValue({ id: 11, ...baru, aktif: true });
    const res = await kirim('post', '/jenis', baru);
    expect(res.status).toBe(201);
    expect(db.jenisBarang.create).toHaveBeenCalledWith({ data: baru });
  });
  it('persen di luar rentang parameter → 400', async () => {
    const res = await kirim('post', '/jenis', { ...baru, persen_pinjaman_maks: 95 });
    expect(res.status).toBe(400);
  });
  it('nama ganda → 409', async () => {
    db.jenisBarang.create.mockRejectedValue(Object.assign(new Error('dup'), { code: 'P2002' }));
    const res = await kirim('post', '/jenis', baru);
    expect(res.status).toBe(409);
  });
  it('ubah persen lewat master data → 400 (pakai halaman Parameter)', async () => {
    const res = await kirim('put', '/jenis/1', { persen_pinjaman_maks: 75 });
    expect(res.status).toBe(400);
  });
  it('jenis yang sudah dipakai transaksi → 409', async () => {
    db.jenisBarang.findUnique.mockResolvedValue({ id: 1 });
    db.transaksiGadai.count.mockResolvedValue(1);
    const res = await kirim('delete', '/jenis/1');
    expect(res.status).toBe(409);
    expect(db.jenisBarang.delete).not.toHaveBeenCalled();
  });
  it('anggota tidak bisa menambah jenis → 403', async () => {
    const res = await kirim('post', '/jenis', baru, 'anggota');
    expect(res.status).toBe(403);
  });
});
