import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  findUnique: vi.fn(),
  findFirst: vi.fn(),
  findMany: vi.fn(),
  update: vi.fn(),
}));
vi.mock('../src/lib/prisma.js', () => ({
  prisma: { anggota: db, $transaction: (fn) => fn({ anggota: db }) },
}));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { kodeAnggotaBerikutnya } = await import('../src/modules/anggota/anggota.service.js');

const app = createApp();
const token = (peran) =>
  `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const verifikasi = (body, peran = 'pengurus') =>
  request(app).patch('/api/v1/anggota/1/verifikasi').set('Authorization', token(peran)).send(body);

beforeEach(() => vi.clearAllMocks());

describe('hak akses /anggota', () => {
  it('tanpa token → 401', async () => {
    const res = await request(app).get('/api/v1/anggota');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('BELUM_MASUK');
  });
  it('peran anggota → 403', async () => {
    const res = await request(app).get('/api/v1/anggota').set('Authorization', token('anggota'));
    expect(res.status).toBe(403);
  });
});

describe('GET /anggota', () => {
  it('default status menunggu dan tidak memilih nik_hmac', async () => {
    db.findMany.mockResolvedValue([]);
    const res = await request(app).get('/api/v1/anggota').set('Authorization', token('pengurus'));
    expect(res.status).toBe(200);
    const arg = db.findMany.mock.calls[0][0];
    expect(arg.where).toEqual({ status_akun: 'menunggu' });
    expect(arg.select.nik_hmac).toBeUndefined();
  });
  it('cari kode anggota (gadai langsung): tanpa saring status, kode dikapitalkan', async () => {
    db.findMany.mockResolvedValue([]);
    await request(app).get('/api/v1/anggota?kode=ag-0191').set('Authorization', token('pengurus'));
    const arg = db.findMany.mock.calls[0][0];
    expect(arg.where).toEqual({ kode_anggota: 'AG-0191' });
    expect(arg.select).toMatchObject({
      kode_anggota: true,
      nama_sesuai_ktp: true,
      status_akun: true,
    });
    expect(arg.select.nik_hmac).toBeUndefined();
  });
  it('detail tidak ada → 404', async () => {
    db.findUnique.mockResolvedValue(null);
    const res = await request(app)
      .get('/api/v1/anggota/99')
      .set('Authorization', token('pengurus'));
    expect(res.status).toBe(404);
  });
});

describe('PATCH /anggota/:id/verifikasi', () => {
  it('tolak tanpa alasan → 400 VALIDASI_GAGAL', async () => {
    const res = await verifikasi({ aksi: 'tolak' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDASI_GAGAL');
    expect(res.body.error.details[0].field).toBe('alasan');
  });
  it('aksi tidak dikenal → 400', async () => {
    expect((await verifikasi({ aksi: 'setuju' })).status).toBe(400);
  });
  it('terima → aktif, kode_anggota, jejak verifikator', async () => {
    db.findUnique.mockResolvedValue({ status_akun: 'menunggu' });
    db.findFirst.mockResolvedValue(null);
    db.update.mockImplementation(({ data }) => data);
    const res = await verifikasi({ aksi: 'terima' });
    expect(res.status).toBe(200);
    expect(res.body.data.status_akun).toBe('aktif');
    expect(res.body.data.kode_anggota).toMatch(/^AG-\d{4}-0001$/);
    expect(res.body.data.diverifikasi_oleh).toBe(7);
    expect(res.body.data.diverifikasi_pada).toBeTruthy();
  });
  it('tolak dengan alasan → ditolak + alasan_tolak', async () => {
    db.findUnique.mockResolvedValue({ status_akun: 'menunggu' });
    db.update.mockImplementation(({ data }) => data);
    const res = await verifikasi({ aksi: 'tolak', alasan: '  Foto KTP buram  ' });
    expect(res.body.data).toMatchObject({ status_akun: 'ditolak', alasan_tolak: 'Foto KTP buram' });
    expect(res.body.data.kode_anggota).toBeUndefined();
  });
  it('sudah diverifikasi → 409', async () => {
    db.findUnique.mockResolvedValue({ status_akun: 'aktif' });
    const res = await verifikasi({ aksi: 'terima' });
    expect(res.status).toBe(409);
    expect(db.update).not.toHaveBeenCalled();
  });
  it('kode anggota bentrok (P2002) → 409, bukan 500', async () => {
    db.findUnique.mockResolvedValue({ status_akun: 'menunggu' });
    db.findFirst.mockResolvedValue(null);
    db.update.mockRejectedValue(Object.assign(new Error('unique'), { code: 'P2002' }));
    const res = await verifikasi({ aksi: 'terima' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('KONFLIK');
  });
});

describe('kodeAnggotaBerikutnya', () => {
  const t = new Date('2026-11-18T03:00:00Z');
  it('nomor pertama bulan ini', () => expect(kodeAnggotaBerikutnya(null, t)).toBe('AG-2611-0001'));
  it('lanjut dari kode terakhir', () =>
    expect(kodeAnggotaBerikutnya('AG-2611-0041', t)).toBe('AG-2611-0042'));
  it('bulan baru mulai lagi dari 0001 (zona WIB)', () =>
    expect(kodeAnggotaBerikutnya('AG-2611-0041', new Date('2026-11-30T17:30:00Z'))).toBe(
      'AG-2612-0001',
    ));
});
