/**
 * Tes lelang dua langkah (FR-21, BR-04, BR-25): masuk lelang (→ Dilelang), lalu tandai terjual
 * (→ Terjual) + selisih hasil. Prisma tiruan.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  transaksiGadai: { findUnique: vi.fn(), updateMany: vi.fn() },
  pembayaranBunga: { aggregate: vi.fn() },
  buktiPembayaran: { findFirst: vi.fn() },
  parameterGadai: { findMany: vi.fn() },
  jejakAudit: { create: vi.fn() },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');

const app = createApp();
const token = (peran) =>
  `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const masuk = (peran = 'pengurus') =>
  request(app)
    .post('/api/v1/transaksi/GD-2611-0005/lelang/masuk')
    .set('Authorization', token(peran));
const lelang = (body, peran = 'pengurus') =>
  request(app)
    .post('/api/v1/transaksi/GD-2611-0005/lelang')
    .set('Authorization', token(peran))
    .send(body);

// Gadai 10 Nov 2026, Rp3.500.000, bunga 2% (Rp70.000), belum pernah bayar: jatuh tempo 10 Des 2026.
const transaksi = {
  id: 99,
  kode: 'GD-2611-0005',
  status: 'gadai_aktif',
  tanggal_gadai: new Date('2026-11-10T03:00:00Z'),
  jatuh_tempo: new Date('2026-12-10T00:00:00Z'),
  pinjaman_disetujui: 3_500_000n,
  bunga_persen: 2,
  kode_verifikasi: 'K7P2QA',
};
// Sudah dimasukkan ke lelang 11 Apr 2027 pukul 10.00 WIB.
const dilelang = {
  ...transaksi,
  status: 'dilelang',
  tanggal_masuk_lelang: new Date('2027-04-11T03:00:00Z'),
};
const isian = { tanggal_lelang: '2027-04-12', hasil_lelang: 4_000_000 };

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2027-04-15T02:00:00Z'));
  db.$transaction.mockImplementation((fn) => fn(db));
  db.transaksiGadai.findUnique.mockResolvedValue(transaksi);
  db.transaksiGadai.updateMany.mockResolvedValue({ count: 1 });
  db.pembayaranBunga.aggregate.mockResolvedValue({ _max: { bulan_sampai: null } });
  db.buktiPembayaran.findFirst.mockResolvedValue(null);
  db.parameterGadai.findMany.mockResolvedValue([{ kunci: 'batas_lelang_bulan', nilai: '4' }]);
  db.jejakAudit.create.mockResolvedValue({});
});
afterEach(() => vi.useRealTimers());

describe('POST /transaksi/:kode/lelang/masuk', () => {
  it('melewati batas lelang → Dilelang + tanggal masuk + kewajiban hari ini, jejak audit', async () => {
    const res = await masuk();
    expect(res.status).toBe(200);
    // 15 Apr: jatuh tempo 10 Des, 10 Jan, 10 Feb, 10 Mar, 10 Apr lewat → 5 bulan tertunggak.
    expect(res.body.data).toEqual({
      kode: 'GD-2611-0005',
      status: 'dilelang',
      tanggal_masuk_lelang: '2027-04-15T09:00:00+07:00',
      pokok: 3_500_000,
      bulan_tertunggak: 5,
      bunga_tertunggak: 350_000,
      kewajiban: 3_850_000,
    });
    expect(db.transaksiGadai.updateMany.mock.calls[0][0]).toEqual({
      where: {
        id: 99,
        status: 'gadai_aktif',
        jatuh_tempo: transaksi.jatuh_tempo,
        pinjaman_disetujui: 3_500_000n,
      },
      data: { status: 'dilelang', tanggal_masuk_lelang: new Date('2027-04-15T02:00:00Z') },
    });
    expect(db.jejakAudit.create.mock.calls[0][0].data).toMatchObject({
      entitas: 'TransaksiGadai',
      entitas_id: 99,
      aksi: 'masuk_lelang',
      pelaku_id: 7,
    });
  });

  it('baru tertunggak 3 bulan → 409 belum melewati batas lelang', async () => {
    vi.setSystemTime(new Date('2027-03-05T02:00:00Z'));
    const res = await masuk();
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/tertunggak 3 bulan, minimal 4/);
    expect(db.transaksiGadai.updateMany).not.toHaveBeenCalled();
  });

  it('BR-25: ada bukti transfer menunggu → 409', async () => {
    db.buktiPembayaran.findFirst.mockResolvedValue({ kode: 'BP-2704-0001' });
    const res = await masuk();
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/BP-2704-0001/);
    expect(db.transaksiGadai.updateMany).not.toHaveBeenCalled();
  });

  it.each(['dilelang', 'terjual', 'ditebus'])('sudah %s → 409', async (status) => {
    db.transaksiGadai.findUnique.mockResolvedValueOnce({ ...transaksi, status });
    expect((await masuk()).status).toBe(409);
    expect(db.transaksiGadai.updateMany).not.toHaveBeenCalled();
  });

  it('bentrok bersamaan → 409 tanpa jejak audit; tidak ada → 404; anggota & pemilik → 403', async () => {
    db.transaksiGadai.updateMany.mockResolvedValue({ count: 0 });
    expect((await masuk()).status).toBe(409);
    expect(db.jejakAudit.create).not.toHaveBeenCalled();
    db.transaksiGadai.findUnique.mockResolvedValueOnce(null);
    expect((await masuk()).status).toBe(404);
    expect((await masuk('anggota')).status).toBe(403);
    expect((await masuk('pemilik')).status).toBe(403);
  });
});

describe('POST /transaksi/:kode/lelang (tandai terjual)', () => {
  beforeEach(() => db.transaksiGadai.findUnique.mockResolvedValue(dilelang));

  it('Dilelang → Terjual + selisih = hasil − (pokok + bunga tertunggak per tanggal terjual)', async () => {
    const res = await lelang(isian);
    expect(res.status).toBe(200);
    // 12 Apr: 5 jatuh tempo lewat → 5 bulan tertunggak.
    expect(res.body.data).toEqual({
      kode: 'GD-2611-0005',
      status: 'terjual',
      tanggal_lelang: '2027-04-12T00:00:00+07:00',
      hasil_lelang: 4_000_000,
      pokok: 3_500_000,
      bulan_tertunggak: 5,
      bunga_tertunggak: 350_000,
      kewajiban: 3_850_000,
      selisih: 150_000,
    });
    expect(db.transaksiGadai.updateMany.mock.calls[0][0]).toEqual({
      where: { id: 99, status: 'dilelang' },
      data: {
        status: 'terjual',
        tanggal_lelang: new Date('2027-04-11T17:00:00Z'),
        hasil_lelang: 4_000_000n,
      },
    });
    expect(db.jejakAudit.create.mock.calls[0][0].data).toMatchObject({
      entitas: 'TransaksiGadai',
      entitas_id: 99,
      aksi: 'lelang',
      pelaku_id: 7,
    });
  });

  it('kewajiban terus bertambah sampai tanggal terjual', async () => {
    vi.setSystemTime(new Date('2027-05-15T02:00:00Z'));
    const res = await lelang({ ...isian, tanggal_lelang: '2027-05-12' });
    expect(res.body.data).toMatchObject({ bulan_tertunggak: 6, kewajiban: 3_920_000 });
  });

  it('hasil di bawah kewajiban → selisih negatif (kekurangan)', async () => {
    const res = await lelang({ ...isian, hasil_lelang: 3_000_000 });
    expect(res.body.data.selisih).toBe(-850_000);
  });

  it('bulan yang sudah dibayar mengurangi tunggakan', async () => {
    db.pembayaranBunga.aggregate.mockResolvedValue({ _max: { bulan_sampai: 1 } });
    db.transaksiGadai.findUnique.mockResolvedValue({
      ...dilelang,
      jatuh_tempo: new Date('2027-01-10T00:00:00Z'),
    });
    const res = await lelang(isian);
    expect(res.body.data).toMatchObject({ bulan_tertunggak: 4, kewajiban: 3_780_000 });
  });

  it('terjual di hari masuk lelang → jam terjual tidak lebih awal dari jam masuk', async () => {
    const res = await lelang({ ...isian, tanggal_lelang: '2027-04-11' });
    expect(res.status).toBe(200);
    expect(res.body.data.tanggal_lelang).toBe('2027-04-11T10:00:00+07:00');
    expect(db.transaksiGadai.updateMany.mock.calls[0][0].data.tanggal_lelang).toEqual(
      dilelang.tanggal_masuk_lelang,
    );
  });

  it('tanggal sebelum masuk lelang → 400', async () => {
    const res = await lelang({ ...isian, tanggal_lelang: '2027-04-10' });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].message).toMatch(/sebelum tanggal masuk lelang 2027-04-11/);
  });

  it('masih Gadai Aktif → 409 masukkan ke lelang dulu', async () => {
    db.transaksiGadai.findUnique.mockResolvedValueOnce(transaksi);
    const res = await lelang(isian);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/Masukkan ke lelang dulu/);
  });

  it('sudah Terjual / Ditebus → 409; bentrok bersamaan → 409 tanpa jejak audit', async () => {
    db.transaksiGadai.findUnique.mockResolvedValueOnce({ ...dilelang, status: 'terjual' });
    expect((await lelang(isian)).status).toBe(409);
    db.transaksiGadai.findUnique.mockResolvedValueOnce({ ...transaksi, status: 'ditebus' });
    expect((await lelang(isian)).status).toBe(409);
    db.transaksiGadai.updateMany.mockResolvedValue({ count: 0 });
    expect((await lelang(isian)).status).toBe(409);
    expect(db.jejakAudit.create).not.toHaveBeenCalled();
  });

  it.each([
    [{ ...isian, tanggal_lelang: '2026-12-10' }, 'tanggal_lelang'], // tidak setelah jatuh tempo
    [{ ...isian, tanggal_lelang: '2027-04-16' }, 'tanggal_lelang'], // masa depan
    [{ tanggal_lelang: '2027-04-12' }, 'hasil_lelang'],
    [{ ...isian, hasil_lelang: 0 }, 'hasil_lelang'],
    [{ ...isian, hasil_lelang: 1500.5 }, 'hasil_lelang'],
  ])('body %j → 400 di %s', async (body, field) => {
    const res = await lelang(body);
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.field)).toContain(field);
  });

  it('transaksi tidak ada → 404; anggota & pemilik → 403', async () => {
    db.transaksiGadai.findUnique.mockResolvedValueOnce(null);
    expect((await lelang(isian)).status).toBe(404);
    expect((await lelang(isian, 'anggota')).status).toBe(403);
    expect((await lelang(isian, 'pemilik')).status).toBe(403);
  });
});
