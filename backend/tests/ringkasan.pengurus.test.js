/** Tes beranda Pengurus: kartu bulan ini & Aktivitas Terbaru. Prisma tiruan. */
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  transaksiGadai: { aggregate: vi.fn(), findMany: vi.fn() },
  pembayaranBunga: { aggregate: vi.fn(), findMany: vi.fn() },
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { ringkasanPengurus } = await import('../src/modules/ringkasan/ringkasan.pengurus.js');

const app = createApp();
const token = (peran) =>
  `Bearer ${jwt.sign({ id: 9, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const ambil = (peran) =>
  request(app).get('/api/v1/ringkasan/pengurus').set('Authorization', token(peran));

const anggota = { kode_anggota: 'AG-0118', nama_sesuai_ktp: 'Budi Santoso' };

beforeEach(() => {
  vi.clearAllMocks();
  db.pembayaranBunga.aggregate.mockResolvedValue({
    _sum: { nominal: 14800000n },
    _count: { _all: 86 },
  });
  db.transaksiGadai.aggregate.mockResolvedValue({
    _sum: { pokok_tebus: 96400000n },
    _count: { _all: 21 },
  });
  db.transaksiGadai.findMany.mockResolvedValue([
    {
      kode: 'GD-2611-0042',
      nama_barang_snap: 'Gelang emas 10 gr',
      pinjaman_disetujui: 9500000n,
      status: 'gadai_aktif',
      tanggal_gadai: new Date('2026-12-03T03:12:00Z'),
      anggota,
    },
  ]);
  db.pembayaranBunga.findMany.mockResolvedValue([
    {
      kode_kuitansi: 'KW-2612-0001',
      nominal: 70000n,
      metode: 'tunai',
      status: 'valid',
      tanggal_bayar: new Date('2026-12-02T08:00:00Z'),
      transaksi: { kode: 'GD-2611-0042', nama_barang_snap: 'Gelang emas 10 gr', anggota },
    },
  ]);
});

describe('GET /ringkasan/pengurus', () => {
  it('mengembalikan angka bulan ini dan aktivitas terbaru tanpa BigInt', async () => {
    const res = await ambil('pengurus');

    expect(res.status).toBe(200);
    expect(res.body.data.bulan_ini).toEqual({
      bunga_diterima: 14800000,
      jumlah_pembayaran: 86,
      jumlah_penebusan: 21,
      pokok_kembali: 96400000,
    });
    expect(res.body.data.transaksi_terakhir[0]).toEqual({
      kode: 'GD-2611-0042',
      anggota: { kode_anggota: 'AG-0118', nama: 'Budi Santoso' },
      nama_barang: 'Gelang emas 10 gr',
      pinjaman: 9500000,
      status: 'gadai_aktif',
      waktu: '2026-12-03T03:12:00.000Z',
    });
    expect(res.body.data.pembayaran_terakhir[0]).toMatchObject({
      kode_kuitansi: 'KW-2612-0001',
      kode: 'GD-2611-0042',
      nominal: 70000,
      anggota: { nama: 'Budi Santoso' },
    });
  });

  it('menolak pemilik dan anggota dengan 403', async () => {
    expect((await ambil('pemilik')).status).toBe(403);
    expect((await ambil('anggota')).status).toBe(403);
  });
});

describe('ringkasanPengurus', () => {
  it('memakai rentang bulan WIB: 1 Des 00.30 WIB masih bulan Desember', async () => {
    await ringkasanPengurus(new Date('2026-11-30T17:30:00Z'));

    const rentang = { gte: new Date('2026-11-30T17:00:00Z'), lt: new Date('2026-12-31T17:00:00Z') };
    expect(db.pembayaranBunga.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: 'valid', tanggal_bayar: rentang } }),
    );
    expect(db.transaksiGadai.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: 'ditebus', tanggal_tebus: rentang } }),
    );
  });

  it('bulan tanpa pembayaran/penebusan menghasilkan 0, bukan null', async () => {
    db.pembayaranBunga.aggregate.mockResolvedValue({
      _sum: { nominal: null },
      _count: { _all: 0 },
    });
    db.transaksiGadai.aggregate.mockResolvedValue({
      _sum: { pokok_tebus: null },
      _count: { _all: 0 },
    });

    const { bulan_ini } = await ringkasanPengurus();
    expect(bulan_ini).toEqual({
      bunga_diterima: 0,
      jumlah_pembayaran: 0,
      jumlah_penebusan: 0,
      pokok_kembali: 0,
    });
  });
});
