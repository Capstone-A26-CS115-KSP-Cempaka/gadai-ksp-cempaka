/** Tes pembatalan pembayaran bunga & penebusan yang salah dicatat (FR-16), hari yang sama. Prisma tiruan. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  transaksiGadai: { findUnique: vi.fn(), updateMany: vi.fn() },
  pembayaranBunga: { findFirst: vi.fn(), updateMany: vi.fn() },
  penebusan: { updateMany: vi.fn() },
  buktiPembayaran: { findFirst: vi.fn() },
  jejakAudit: { create: vi.fn() },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));
const pemicu = vi.hoisted(() => ({ perbaruiPrediksi: vi.fn() }));
vi.mock('../src/modules/prediksi/prediksi.service.js', async (asli) => ({
  ...(await asli()),
  perbaruiPrediksi: pemicu.perbaruiPrediksi, // FR-19: prediksi diperbarui setelah kejadian
}));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');

const app = createApp();
const token = (peran) =>
  `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const batal = (body, { id = 21, peran = 'pengurus', kode = 'GD-2611-0005' } = {}) =>
  request(app)
    .patch(`/api/v1/transaksi/${kode}/pembayaran/${id}/batal`)
    .set('Authorization', token(peran))
    .send(body);
const alasan = { alasan: 'Salah pilih jumlah bulan' };

// Gadai 10 Nov 2026, sudah bayar bulan 1–3 (dua kuitansi): jatuh tempo 10 Feb 2027.
const transaksi = {
  id: 99,
  kode: 'GD-2611-0005',
  status: 'gadai_aktif',
  tanggal_gadai: new Date('2026-11-10T03:00:00Z'),
  jatuh_tempo: new Date('2027-02-10T00:00:00Z'),
  pinjaman_disetujui: 3_500_000n,
  bunga_persen: 2,
  kode_verifikasi: 'K7P2QA',
};
const terakhir = {
  id: 21,
  kode_kuitansi: 'KW-261210-002',
  bulan_dari: 2,
  bulan_sampai: 3,
  status: 'valid',
  dicatat_pada: new Date(), // dicatat hari ini
};

beforeEach(() => {
  vi.clearAllMocks();
  db.$transaction.mockImplementation((fn) => fn(db));
  db.transaksiGadai.findUnique.mockResolvedValue(transaksi);
  db.transaksiGadai.updateMany.mockResolvedValue({ count: 1 });
  db.buktiPembayaran.findFirst.mockResolvedValue(null);
  // Panggilan 1: pembayaran yang diminta; panggilan 2: pembayaran valid terakhir.
  db.pembayaranBunga.findFirst.mockResolvedValue(terakhir);
  db.pembayaranBunga.updateMany.mockResolvedValue({ count: 1 });
  db.jejakAudit.create.mockResolvedValue({});
});

describe('PATCH /transaksi/:kode/pembayaran/:id/batal', () => {
  it('batal → status batal + alasan, jatuh tempo mundur ke bulan sebelumnya, jejak audit', async () => {
    const res = await batal(alasan);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      id: 21,
      kuitansi: 'KW-261210-002',
      status: 'batal',
      alasan_batal: 'Salah pilih jumlah bulan',
      bulan_dari: 2,
      bulan_sampai: 3,
      jatuh_tempo: '2027-01-10', // tersisa bulan 1 terbayar
    });
    expect(db.pembayaranBunga.updateMany.mock.calls[0][0]).toEqual({
      where: { id: 21, status: 'valid' },
      data: { status: 'batal', alasan_batal: 'Salah pilih jumlah bulan' },
    });
    expect(db.transaksiGadai.updateMany.mock.calls[0][0]).toEqual({
      where: {
        id: 99,
        status: 'gadai_aktif',
        jatuh_tempo: transaksi.jatuh_tempo,
        pinjaman_disetujui: 3_500_000n,
      },
      data: { jatuh_tempo: new Date('2027-01-10T00:00:00Z') },
    });
    expect(db.jejakAudit.create.mock.calls[0][0].data).toMatchObject({
      entitas: 'PembayaranBunga',
      entitas_id: 21,
      aksi: 'batal',
      pelaku_id: 7,
    });
    expect(pemicu.perbaruiPrediksi).toHaveBeenCalledWith(99);
  });

  it('batal satu-satunya pembayaran → jatuh tempo kembali 1 bulan dari gadai', async () => {
    db.pembayaranBunga.findFirst.mockResolvedValue({ ...terakhir, bulan_dari: 1, bulan_sampai: 1 });
    const res = await batal(alasan);
    expect(res.body.data.jatuh_tempo).toBe('2026-12-10');
  });

  it('bukan pembayaran valid terakhir → 409 sebut kuitansi terbaru, tidak ada yang berubah', async () => {
    db.pembayaranBunga.findFirst
      .mockResolvedValueOnce({
        ...terakhir,
        id: 20,
        kode_kuitansi: 'KW-261110-001',
        bulan_dari: 1,
        bulan_sampai: 1,
      })
      .mockResolvedValueOnce(terakhir);
    const res = await batal(alasan, { id: 20 });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/terbaru dulu \(KW-261210-002\)/);
    expect(db.pembayaranBunga.updateMany).not.toHaveBeenCalled();
    expect(db.jejakAudit.create).not.toHaveBeenCalled();
  });

  it('sudah batal → 409; milik transaksi lain / tidak ada → 404', async () => {
    db.pembayaranBunga.findFirst.mockResolvedValueOnce({ ...terakhir, status: 'batal' });
    expect((await batal(alasan)).status).toBe(409);
    db.pembayaranBunga.findFirst.mockResolvedValueOnce(null);
    expect((await batal(alasan)).status).toBe(404);
    expect(db.pembayaranBunga.findFirst.mock.calls[1][0].where).toEqual({
      id: 21,
      transaksi_id: 99,
    });
  });

  it('dicatat kemarin → 409 hanya hari yang sama, tidak ada yang berubah', async () => {
    db.pembayaranBunga.findFirst.mockResolvedValue({
      ...terakhir,
      dicatat_pada: new Date(Date.now() - 86_400_000),
    });
    const res = await batal(alasan);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/hari yang sama/);
    expect(db.pembayaranBunga.updateMany).not.toHaveBeenCalled();
  });

  it('transaksi sudah Ditebus → 409; ada bukti transfer menunggu → 409', async () => {
    db.transaksiGadai.findUnique.mockResolvedValueOnce({ ...transaksi, status: 'ditebus' });
    expect((await batal(alasan)).status).toBe(409);
    db.buktiPembayaran.findFirst.mockResolvedValueOnce({ kode: 'BP-2612-0001' });
    const res = await batal(alasan);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/BP-2612-0001/);
    expect(db.pembayaranBunga.updateMany).not.toHaveBeenCalled();
  });

  it('bentrok (dibatalkan/dibayar bersamaan) → 409 dan transaksi dibatalkan', async () => {
    db.transaksiGadai.updateMany.mockResolvedValue({ count: 0 });
    expect((await batal(alasan)).status).toBe(409);
    expect(db.jejakAudit.create).not.toHaveBeenCalled();
    expect(pemicu.perbaruiPrediksi).not.toHaveBeenCalled();
  });

  it.each([[{}], [{ alasan: 'buru' }], [{ alasan: ' '.repeat(10) }]])(
    'alasan %j → 400',
    async (body) => {
      const res = await batal(body);
      expect(res.status).toBe(400);
      expect(res.body.error.details.map((d) => d.field)).toContain('alasan');
    },
  );

  it('id bukan angka → 400; anggota & pemilik → 403', async () => {
    expect((await batal(alasan, { id: 'abc' })).status).toBe(400);
    expect((await batal(alasan, { peran: 'anggota' })).status).toBe(403);
    expect((await batal(alasan, { peran: 'pemilik' })).status).toBe(403);
  });
});

describe('PATCH /transaksi/:kode/tebus/batal', () => {
  const batalTebus = (body, peran = 'pengurus') =>
    request(app)
      .patch('/api/v1/transaksi/GD-2611-0005/tebus/batal')
      .set('Authorization', token(peran))
      .send(body);
  const ditebus = (dicatat_pada = new Date()) => ({
    id: 99,
    status: 'ditebus',
    tanggal_tebus: new Date('2026-12-03T03:00:00Z'),
    penebusan: [
      { id: 5, kode_kuitansi: 'KW-261203-004', dicatat_pada, pokok: 3_500_000n, bunga: 70_000n },
    ],
  });

  beforeEach(() => {
    db.penebusan.updateMany.mockResolvedValue({ count: 1 });
  });

  it('hari yang sama → Penebusan batal + alasan, transaksi kembali Gadai Aktif, jejak audit', async () => {
    db.transaksiGadai.findUnique.mockResolvedValue(ditebus());
    const res = await batalTebus(alasan);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      kode: 'GD-2611-0005',
      kuitansi: 'KW-261203-004',
      status: 'batal',
      alasan_batal: 'Salah pilih jumlah bulan',
    });
    expect(db.penebusan.updateMany.mock.calls[0][0]).toEqual({
      where: { id: 5, status: 'valid' },
      data: { status: 'batal', alasan_batal: 'Salah pilih jumlah bulan' },
    });
    expect(db.transaksiGadai.updateMany.mock.calls[0][0]).toEqual({
      where: { id: 99, status: 'ditebus' },
      data: {
        status: 'gadai_aktif',
        tanggal_tebus: null,
        metode_tebus: null,
        pokok_tebus: null,
        bunga_tebus: null,
      },
    });
    expect(db.jejakAudit.create.mock.calls[0][0].data).toMatchObject({
      entitas: 'Penebusan',
      entitas_id: 5,
      aksi: 'batal',
      pelaku_id: 7,
    });
  });

  it('kemarin → 409; masih Gadai Aktif → 409; bentrok → 409', async () => {
    db.transaksiGadai.findUnique.mockResolvedValueOnce(ditebus(new Date(Date.now() - 86_400_000)));
    expect((await batalTebus(alasan)).status).toBe(409);
    db.transaksiGadai.findUnique.mockResolvedValueOnce({
      ...ditebus(),
      status: 'gadai_aktif',
      penebusan: [],
    });
    expect((await batalTebus(alasan)).status).toBe(409);
    expect(db.penebusan.updateMany).not.toHaveBeenCalled();
    db.transaksiGadai.findUnique.mockResolvedValueOnce(ditebus());
    db.penebusan.updateMany.mockResolvedValueOnce({ count: 0 });
    expect((await batalTebus(alasan)).status).toBe(409);
    expect(db.jejakAudit.create).not.toHaveBeenCalled();
  });

  it('tanpa alasan → 400; anggota → 403', async () => {
    expect((await batalTebus({})).status).toBe(400);
    expect((await batalTebus(alasan, 'anggota')).status).toBe(403);
  });
});
