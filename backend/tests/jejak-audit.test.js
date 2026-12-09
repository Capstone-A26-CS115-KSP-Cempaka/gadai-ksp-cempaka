/** Tes GET /api/v1/jejak-audit (FR-31, halaman Akun pengurus). Prisma tiruan. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  jejakAudit: { findMany: vi.fn(), findFirst: vi.fn() },
  transaksiGadai: { findMany: vi.fn() },
  pembayaranBunga: { findMany: vi.fn() },
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');

const app = createApp();
const ambil = (peran = 'pengurus') =>
  request(app)
    .get('/api/v1/jejak-audit')
    .set(
      'Authorization',
      `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`,
    );

const waktu = new Date('2026-12-02T01:00:00Z');

beforeEach(() => {
  vi.clearAllMocks();
  db.jejakAudit.findMany.mockResolvedValue([
    { id: 9n, entitas: 'Pengguna', entitas_id: 7, aksi: 'login', waktu },
    { id: 8n, entitas: 'TransaksiGadai', entitas_id: 3, aksi: 'koreksi', waktu },
    { id: 7n, entitas: 'PembayaranBunga', entitas_id: 4, aksi: 'batal', waktu },
    { id: 6n, entitas: 'ParameterGadai', entitas_id: 0, aksi: 'ubah', waktu },
    { id: 5n, entitas: 'Baru', entitas_id: 1, aksi: 'aksi_baru', waktu },
  ]);
  db.jejakAudit.findFirst.mockResolvedValue({ waktu });
  db.transaksiGadai.findMany.mockResolvedValue([{ id: 3, kode: 'GD-2611-0042' }]);
  db.pembayaranBunga.findMany.mockResolvedValue([{ id: 4, kode_kuitansi: 'KW-261202-001' }]);
});

describe('GET /api/v1/jejak-audit', () => {
  it('login terakhir + aktivitas milik pengguna sendiri dengan kode objek', async () => {
    const res = await ambil();
    expect(res.status).toBe(200);
    expect(res.body.data.login_terakhir).toBe(waktu.toISOString());
    expect(res.body.data.aktivitas.map(({ aksi, objek }) => [aksi, objek])).toEqual([
      ['Masuk ke aplikasi', null],
      ['Koreksi data transaksi', 'GD-2611-0042'],
      ['Membatalkan pembayaran', 'KW-261202-001'],
      ['Mengubah', 'Parameter gadai'],
      ['aksi baru', 'Baru'],
    ]);
    expect(res.body.data.aktivitas[0].id).toBe('9');
    expect(db.jejakAudit.findMany.mock.calls[0][0]).toMatchObject({
      where: { pelaku_id: 7 },
      take: 20,
    });
    // login terakhir = login sebelum sesi ini, bukan login yang barusan
    expect(db.jejakAudit.findFirst.mock.calls[0][0]).toMatchObject({
      where: { pelaku_id: 7, aksi: 'login' },
      orderBy: { waktu: 'desc' },
      skip: 1,
    });
    // IP & isi perubahan tidak ikut dikirim
    expect(db.jejakAudit.findMany.mock.calls[0][0].select).not.toHaveProperty('ip');
  });

  it('baru sekali login (belum ada login sebelumnya) -> login_terakhir null', async () => {
    db.jejakAudit.findFirst.mockResolvedValue(null);
    db.jejakAudit.findMany.mockResolvedValue([]);
    const res = await ambil();
    expect(res.body.data).toEqual({ login_terakhir: null, aktivitas: [] });
  });

  it('anggota -> 403', async () => {
    expect((await ambil('anggota')).status).toBe(403);
  });

  it('pemilik -> 200, tetap hanya aktivitas akunnya sendiri', async () => {
    expect((await ambil('pemilik')).status).toBe(200);
    expect(db.jejakAudit.findMany.mock.calls[0][0].where).toEqual({ pelaku_id: 7 });
  });

  it('tanpa token -> 401', async () => {
    expect((await request(app).get('/api/v1/jejak-audit')).status).toBe(401);
  });
});
