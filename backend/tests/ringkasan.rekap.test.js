/** Tes rekap bulanan & ekspor CSV (FR-24). Prisma tiruan. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  pembayaranBunga: { aggregate: vi.fn() },
  transaksiGadai: { aggregate: vi.fn(), findMany: vi.fn() },
  penebusan: { aggregate: vi.fn() },
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { selCsv } = await import('../src/modules/ringkasan/ringkasan.rekap.js');

const app = createApp();
const ambil = (url, peran = 'pemilik') =>
  request(app)
    .get(`/api/v1/ringkasan${url}`)
    .set(
      'Authorization',
      `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`,
    );

beforeEach(() => {
  vi.clearAllMocks();
  db.pembayaranBunga.aggregate.mockResolvedValue({ _sum: { nominal: 140_000n }, _count: 2 });
  db.penebusan.aggregate.mockResolvedValue({
    _sum: { pokok: 3_500_000n, bunga: 70_000n },
    _count: 1,
  });
  db.transaksiGadai.aggregate
    .mockResolvedValueOnce({ _sum: { pinjaman_disetujui: 4_000_000n }, _count: 1 }) // baru
    .mockResolvedValueOnce({ _sum: { pinjaman_disetujui: 2_000_000n }, _count: 1 }) // lelang
    .mockResolvedValueOnce({ _sum: { pinjaman_disetujui: 9_000_000n }, _count: 3 }); // beredar
  db.transaksiGadai.findMany.mockResolvedValue([
    {
      kode: 'GD-2611-0001',
      tanggal_gadai: new Date('2026-11-03T00:00:00Z'),
      nama_barang_snap: 'Laptop Asus, "TUF"',
      pinjaman_disetujui: 4_000_000n,
      status: 'gadai_aktif',
      anggota: { kode_anggota: 'AG-2611-0001' },
    },
  ]);
});

describe('GET /ringkasan/rekap', () => {
  it('angka rekap satu bulan dengan rentang WIB', async () => {
    const res = await ambil('/rekap?bulan=2026-11');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      bulan: '2026-11',
      label: 'Nov 2026',
      pendapatan_bunga: 140_000,
      bunga_saat_tebus: 70_000,
      pinjaman_baru: { jumlah: 1, nominal: 4_000_000 },
      penebusan: { jumlah: 1, pokok: 3_500_000 },
      lelang: { jumlah: 1, pokok: 2_000_000 },
      pokok_beredar_akhir_bulan: { jumlah: 3, nominal: 9_000_000 },
    });
    // Sama dengan dasbor FR-22: pembayaran bunga valid di bulan itu (1 Nov 00.00 WIB s.d. 1 Des).
    expect(db.pembayaranBunga.aggregate.mock.calls[0][0].where).toEqual({
      status: 'valid',
      tanggal_bayar: {
        gte: new Date('2026-10-31T17:00:00Z'),
        lt: new Date('2026-11-30T17:00:00Z'),
      },
    });
    expect(res.body.data.transaksi_baru[0]).not.toHaveProperty('nik_tersamar');
  });

  it('bulan salah format → 400; anggota → 403; pengurus → 200', async () => {
    expect((await ambil('/rekap?bulan=2026-13')).status).toBe(400);
    expect((await ambil('/rekap')).status).toBe(400);
    expect((await ambil('/rekap?bulan=2026-11', 'anggota')).status).toBe(403);
    expect((await ambil('/rekap?bulan=2026-11', 'pengurus')).status).toBe(200);
  });

  it('ekspor CSV berisi rekap dan transaksi baru', async () => {
    const res = await ambil('/rekap/ekspor?bulan=2026-11');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toContain('rekap-2026-11.csv');
    expect(res.text).toContain('Pendapatan bunga (pembayaran bunga),2,140000');
    expect(res.text).toContain(
      'GD-2611-0001,2026-11-03,AG-2611-0001,"Laptop Asus, ""TUF""",4000000',
    );
  });

  it('sel CSV menetralkan rumus', () => {
    expect(selCsv('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(selCsv('-5')).toBe("'-5");
    expect(selCsv(12)).toBe('12');
  });
});
