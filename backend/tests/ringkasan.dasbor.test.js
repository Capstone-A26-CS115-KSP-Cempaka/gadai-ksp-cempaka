/** Tes dasbor ringkasan & pemantauan transaksi Pemilik (FR-22). Prisma tiruan. */
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({
  transaksiGadai: {
    count: vi.fn(),
    aggregate: vi.fn(),
    findMany: vi.fn(),
  },
  pembayaranBunga: {
    aggregate: vi.fn(),
  },
}));
const daftarPemantauan = vi.hoisted(() => vi.fn());

vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));
vi.mock('../src/modules/pemantauan/pemantauan.service.js', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    daftarPemantauan,
  };
});

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');

const app = createApp();
const token = (peran) =>
  `Bearer ${jwt.sign({ id: 9, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const ambil = (path, peran = 'pemilik') =>
  request(app).get(`/api/v1${path}`).set('Authorization', token(peran));

beforeEach(() => {
  vi.clearAllMocks();
});

describe('GET /ringkasan/pemilik', () => {
  it('mengembalikan metrik gadai_aktif, pembayaran valid, dan hitungan menunggak dari pemantauan', async () => {
    db.transaksiGadai.count.mockResolvedValue(616);
    db.transaksiGadai.aggregate.mockResolvedValue({
      _sum: { pinjaman_disetujui: 1500000000n },
    });
    db.pembayaranBunga.aggregate.mockResolvedValue({
      _sum: { nominal: 42500000n },
    });
    daftarPemantauan.mockResolvedValue({
      ringkasan: { menunggak: 19, siap_lelang: 3, mendekati_lelang: 5, mendekati_jatuh_tempo: 12 },
      data: [],
    });

    const res = await ambil('/ringkasan/pemilik', 'pemilik');

    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      jumlah_gadai_aktif: 616,
      total_pinjaman_beredar: 1500000000,
      bunga_diterima_bulan_ini: 42500000,
      jumlah_menunggak: 19,
    });
    expect(res.body.data.grafik_bulanan).toHaveLength(6);
    expect(db.transaksiGadai.count).toHaveBeenCalledWith({
      where: { status: 'gadai_aktif' },
    });
    expect(db.pembayaranBunga.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ status: 'valid' }),
      }),
    );
  });

  it('menolak peran pengurus dan anggota dengan 403', async () => {
    expect((await ambil('/ringkasan/pemilik', 'pengurus')).status).toBe(403);
    expect((await ambil('/ringkasan/pemilik', 'anggota')).status).toBe(403);
  });
});

describe('GET /ringkasan/transaksi', () => {
  it('mengembalikan daftar transaksi terpaginasi tanpa field sensitif', async () => {
    daftarPemantauan.mockResolvedValue({ ringkasan: { menunggak: 0 }, data: [] });
    db.transaksiGadai.count.mockResolvedValue(2);
    db.transaksiGadai.findMany.mockResolvedValue([
      {
        id: 1,
        kode: 'GD-2026-0001',
        nama_barang_snap: 'Laptop Asus',
        jumlah: 1,
        grade_kondisi: 'A',
        pinjaman_disetujui: 3000000n,
        bunga_per_bulan: 60000n,
        tanggal_gadai: new Date('2026-11-01T00:00:00Z'),
        jatuh_tempo: new Date('2026-12-01'),
        lokasi_barang: 'Rak A-1',
        status: 'gadai_aktif',
        anggota: { kode_anggota: 'AG-0001', nama_sesuai_ktp: 'Budi Santoso' },
      },
    ]);

    const res = await ambil('/ringkasan/transaksi?status=gadai_aktif&page=1&limit=20', 'pemilik');

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 2, total_halaman: 1 });
  });

  it('mengambil kode menunggak dari pemantauan dan membaca detail lengkapnya dari DB', async () => {
    daftarPemantauan.mockResolvedValue({
      ringkasan: { menunggak: 1 },
      data: [{ kode: 'GD-2026-0099' }],
    });
    db.transaksiGadai.count.mockResolvedValue(1);
    db.transaksiGadai.findMany.mockResolvedValue([
      {
        id: 99,
        kode: 'GD-2026-0099',
        nama_barang_snap: 'Motor Honda Beat',
        jumlah: 1,
        grade_kondisi: 'B',
        pinjaman_disetujui: 5000000n,
        bunga_per_bulan: 100000n,
        tanggal_gadai: new Date('2026-09-01T00:00:00Z'),
        jatuh_tempo: new Date('2026-10-01'),
        lokasi_barang: 'Rak A-7',
        status: 'gadai_aktif',
        anggota: { kode_anggota: 'AG-0099', nama_sesuai_ktp: 'Siti Aminah' },
      },
    ]);

    const res = await ambil('/ringkasan/transaksi?status=menunggak&page=1&limit=20', 'pemilik');

    expect(res.status).toBe(200);
    expect(db.transaksiGadai.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { kode: { in: ['GD-2026-0099'] } },
      }),
    );
    expect(res.body.data[0]).toMatchObject({
      kode: 'GD-2026-0099',
      nama_barang_snap: 'Motor Honda Beat',
      pinjaman_disetujui: 5000000,
      lokasi_barang: 'Rak A-7',
      penanda_pemantauan: 'menunggak',
    });
  });

  it('FR-11: cari, jenis barang, dan rentang jatuh tempo masuk ke saringan', async () => {
    daftarPemantauan.mockResolvedValue({ ringkasan: { menunggak: 0 }, data: [] });
    db.transaksiGadai.count.mockResolvedValue(0);
    db.transaksiGadai.findMany.mockResolvedValue([]);
    const res = await ambil(
      '/ringkasan/transaksi?status=ditebus&cari=GD-26&jenis_barang_id=3&jatuh_tempo_dari=2026-11-01&jatuh_tempo_sampai=2026-11-30',
      'pemilik',
    );
    expect(res.status).toBe(200);
    const { where } = db.transaksiGadai.findMany.mock.calls[0][0];
    expect(where.AND[0]).toEqual({ status: 'ditebus' });
    expect(where.AND[1].OR).toHaveLength(4);
    expect(where.AND[2]).toEqual({ jenis_barang_id: 3 });
    expect(where.AND[3]).toEqual({
      jatuh_tempo: {
        gte: new Date('2026-11-01T00:00:00Z'),
        lte: new Date('2026-11-30T00:00:00Z'),
      },
    });
  });

  it('menolak parameter query tidak valid (mis. status array) dengan 400', async () => {
    const res = await ambil('/ringkasan/transaksi?status=a&status=b', 'pemilik');
    expect(res.status).toBe(400);
  });
});
