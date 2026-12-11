/** Tes GET /api/v1/jejak-audit (FR-31, halaman Jejak Audit pengurus & pemilik). Prisma tiruan. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  jejakAudit: { findMany: vi.fn(), findFirst: vi.fn(), count: vi.fn() },
  transaksiGadai: { findMany: vi.fn() },
  pembayaranBunga: { findMany: vi.fn() },
  penebusan: { findMany: vi.fn() },
  pengajuanGadai: { findMany: vi.fn() },
  pengguna: { findMany: vi.fn() },
  anggota: { findMany: vi.fn() },
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');

const app = createApp();
const ambil = (peran = 'pengurus', query = '') =>
  request(app)
    .get(`/api/v1/jejak-audit${query}`)
    .set(
      'Authorization',
      `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`,
    );

const waktu = new Date('2026-12-02T01:00:00Z');
const pelaku = { id: 7, username: 'pengurus01', peran: 'pengurus' };
const baris = (id, entitas, entitas_id, aksi, lama = null, baru = null) => ({
  id: BigInt(id),
  entitas,
  entitas_id,
  aksi,
  nilai_lama: lama && JSON.stringify(lama),
  nilai_baru: baru && JSON.stringify(baru),
  waktu,
  pelaku,
});

beforeEach(() => {
  vi.clearAllMocks();
  db.jejakAudit.findMany.mockResolvedValue([
    baris(9, 'Pengguna', 7, 'login'),
    baris(
      8,
      'TransaksiGadai',
      3,
      'koreksi',
      { lokasi_barang: 'Rak A' },
      { lokasi_barang: 'Rak B' },
    ),
    baris(7, 'PembayaranBunga', 4, 'batal'),
    baris(6, 'ParameterGadai', 0, 'ubah'),
    baris(5, 'Baru', 1, 'aksi_baru'),
    baris(4, 'Penebusan', 2, 'simpan'),
    baris(3, 'Penebusan', 2, 'batal'),
    baris(2, 'PengajuanGadai', 11, 'review_terima'),
    baris(1, 'Berkas', 50, 'akses_berkas', null, {
      jenis: 'foto_barang',
      pengajuan: 'PG-2612-0020',
    }),
  ]);
  db.jejakAudit.count.mockResolvedValue(9);
  db.jejakAudit.findFirst.mockResolvedValue({ waktu });
  db.transaksiGadai.findMany.mockResolvedValue([{ id: 3, kode: 'GD-2611-0042' }]);
  db.pembayaranBunga.findMany.mockResolvedValue([{ id: 4, kode_kuitansi: 'KW-261202-001' }]);
  db.penebusan.findMany.mockResolvedValue([{ id: 2, kode_kuitansi: 'KW-261209-001' }]);
  db.pengajuanGadai.findMany.mockResolvedValue([{ id: 11, kode: 'PG-2612-0015' }]);
  db.pengguna.findMany.mockResolvedValue([pelaku]);
  db.anggota.findMany.mockResolvedValue([]);
});

describe('GET /api/v1/jejak-audit', () => {
  it('semua aktivitas dengan label aksi, kode objek, pelaku, nilai lama/baru', async () => {
    const res = await ambil();
    expect(res.status).toBe(200);
    const { data } = res.body;
    expect(data.login_terakhir).toBe(waktu.toISOString());
    expect(data.total).toBe(9);
    expect(data.pengguna).toEqual([pelaku]);
    expect(data.aktivitas.map(({ aksi, objek }) => [aksi, objek])).toEqual([
      ['Masuk ke aplikasi', null],
      ['Koreksi data transaksi', 'GD-2611-0042'],
      ['Membatalkan pembayaran', 'KW-261202-001'],
      ['Mengubah', 'Parameter gadai'],
      ['aksi baru', 'Baru'],
      ['Menebus barang', 'KW-261209-001'],
      ['Membatalkan penebusan', 'KW-261209-001'],
      ['Menerima pengajuan', 'PG-2612-0015'],
      ['Membuka berkas', 'Foto barang PG-2612-0020'],
    ]);
    expect(data.aktivitas[1]).toMatchObject({
      id: '8',
      kode_aksi: 'koreksi',
      pelaku,
      nilai_lama: { lokasi_barang: 'Rak A' },
      nilai_baru: { lokasi_barang: 'Rak B' },
    });
    const arg = db.jejakAudit.findMany.mock.calls[0][0];
    expect(arg).toMatchObject({ where: {}, skip: 0, take: 20 });
    // IP tidak ikut dikirim
    expect(arg.select).not.toHaveProperty('ip');
    // login terakhir = login sebelum sesi ini, bukan login yang barusan
    expect(db.jejakAudit.findFirst.mock.calls[0][0]).toMatchObject({
      where: { pelaku_id: 7, aksi: 'login' },
      orderBy: { waktu: 'desc' },
      skip: 1,
    });
  });

  it('filter pengguna, aksi, rentang tanggal WIB, dan halaman', async () => {
    await ambil('pemilik', '?pelaku_id=7&aksi=login&dari=2026-12-01&sampai=2026-12-02&halaman=2');
    const arg = db.jejakAudit.findMany.mock.calls[0][0];
    expect(arg.where).toEqual({
      pelaku_id: 7,
      aksi: 'login',
      waktu: {
        gte: new Date('2026-11-30T17:00:00Z'),
        lt: new Date('2026-12-02T17:00:00Z'),
      },
    });
    expect(arg.skip).toBe(20);
    expect(db.jejakAudit.count.mock.calls[0][0].where).toEqual(arg.where);
  });

  it('tanggal salah format -> 400', async () => {
    const res = await ambil('pengurus', '?dari=01-12-2026');
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].message).toBe('Tanggal harus berformat YYYY-MM-DD.');
  });

  it('pemilik -> 200 dan melihat aktivitas semua pengguna', async () => {
    expect((await ambil('pemilik')).status).toBe(200);
    expect(db.jejakAudit.findMany.mock.calls[0][0].where).toEqual({});
  });

  it('anggota -> 403', async () => {
    expect((await ambil('anggota')).status).toBe(403);
  });

  it('tanpa token -> 401', async () => {
    expect((await request(app).get('/api/v1/jejak-audit')).status).toBe(401);
  });
});
