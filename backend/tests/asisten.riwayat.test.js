/** Tes GET /api/v1/asisten/riwayat (FR-30, pengurus). Prisma tiruan. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  percakapanAsisten: { findMany: vi.fn(), count: vi.fn() },
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');

const app = createApp();
const ambil = (query = '', peran = 'pengurus') =>
  request(app)
    .get(`/api/v1/asisten/riwayat${query}`)
    .set(
      'Authorization',
      `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`,
    );

beforeEach(() => {
  vi.clearAllMocks();
  db.percakapanAsisten.findMany.mockResolvedValue([
    {
      id: 1,
      sesi_id: 'a',
      pertanyaan: 'NIK saya [nomor disamarkan]',
      jawaban: 'Silakan datang ke kantor.',
      intent: 'di_luar_konteks',
      keyakinan: '0.500',
      sumber: '',
      status: 'ok',
      dibuat_pada: new Date('2026-12-01T01:00:00Z'),
      anggota: { kode_anggota: 'AG-2611-0001', nama_sesuai_ktp: 'Budi (CONTOH)' },
    },
  ]);
  db.percakapanAsisten.count.mockResolvedValue(1);
});

describe('GET /asisten/riwayat', () => {
  it('pengurus melihat satu baris per pesan, keyakinan berupa angka', async () => {
    const res = await ambil();
    expect(res.status).toBe(200);
    expect(res.body.data.total).toBe(1);
    expect(res.body.data.percakapan[0]).toMatchObject({
      pertanyaan: 'NIK saya [nomor disamarkan]',
      keyakinan: 0.5,
      anggota: { kode_anggota: 'AG-2611-0001' },
    });
    const arg = db.percakapanAsisten.findMany.mock.calls[0][0];
    expect(arg).toMatchObject({ where: {}, skip: 0, take: 20 });
    expect(arg.select.anggota.select).not.toHaveProperty('nik_tersamar');
  });

  it('filter cari & status, halaman 2', async () => {
    await ambil('?cari=Budi&status=fallback&halaman=2');
    const arg = db.percakapanAsisten.findMany.mock.calls[0][0];
    expect(arg.where.status).toBe('fallback');
    expect(arg.where.OR).toHaveLength(3);
    expect(arg.skip).toBe(20);
  });

  it('anggota dan pemilik → 403; tanpa token → 401', async () => {
    expect((await ambil('', 'anggota')).status).toBe(403);
    expect((await ambil('', 'pemilik')).status).toBe(403);
    expect((await request(app).get('/api/v1/asisten/riwayat')).status).toBe(401);
  });
});
