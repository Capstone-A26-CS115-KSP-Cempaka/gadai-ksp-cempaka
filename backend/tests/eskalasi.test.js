/** Tes eskalasi keluhan ke pengurus (FR-29). Prisma tiruan. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  eskalasi: { findMany: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn(), upsert: vi.fn() },
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { buatEskalasi, ringkas } = await import('../src/modules/eskalasi/eskalasi.service.js');
const { samarkanNomorIdentitas } = await import('../src/utils/samarkan.js');

const app = createApp();
const token = (peran) =>
  `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const ambil = (q = '', peran = 'pengurus') =>
  request(app).get(`/api/v1/eskalasi${q}`).set('Authorization', token(peran));
const tandai = (id, body = { status: 'ditindaklanjuti' }, peran = 'pengurus') =>
  request(app).patch(`/api/v1/eskalasi/${id}`).set('Authorization', token(peran)).send(body);

const baris = (ubah = {}) => ({
  id: 5,
  ringkasan: 'Antrean kantor terlalu lama',
  status: 'baru',
  ditangani_pada: null,
  penangan: null,
  percakapan: {
    pertanyaan: 'Antrean kantor terlalu lama, NIK saya 3519123456789012',
    jawaban: 'Keluhan Anda kami teruskan ke Pengurus.',
    dibuat_pada: new Date('2026-11-25T03:00:00Z'),
    anggota: { kode_anggota: 'AG-0001', nama_sesuai_ktp: 'Budi Contoh' },
  },
  ...ubah,
});

beforeEach(() => {
  vi.clearAllMocks();
  db.eskalasi.findMany.mockResolvedValue([baris()]);
  db.eskalasi.updateMany.mockResolvedValue({ count: 1 });
  db.eskalasi.findUnique.mockResolvedValue(
    baris({
      status: 'ditindaklanjuti',
      ditangani_pada: new Date('2026-11-25T04:00:00Z'),
      penangan: { username: 'pengurus01' },
    }),
  );
});

describe('samarkanNomorIdentitas', () => {
  it.each([
    ['NIK 3519123456789012 saya', 'NIK [nomor disamarkan] saya'],
    ['3519 1234 5678 9012', '[nomor disamarkan]'],
    ['3519.1234.5678.9012', '[nomor disamarkan]'],
    ['3519-12-345678-9012.', '[nomor disamarkan].'],
    ['a3519123456789012b', 'a[nomor disamarkan]b'],
    ['dua: 3519123456789012, 3519123456789013', 'dua: [nomor disamarkan], [nomor disamarkan]'],
    ['bayar Rp 1.550.400 untuk GD-2611-0005', 'bayar Rp 1.550.400 untuk GD-2611-0005'],
    ['telepon 081234567890', 'telepon 081234567890'],
    ['KW-261125-001 tanggal 25-11-2026', 'KW-261125-001 tanggal 25-11-2026'],
  ])('%s', (teks, hasil) => expect(samarkanNomorIdentitas(teks)).toBe(hasil));
});

describe('buatEskalasi', () => {
  it('status baru, ringkasan tanpa NIK, terhubung ke percakapan; dipanggil ulang tidak mengubah', async () => {
    await buatEskalasi(db, 9, 'Pelayanan  buruk\n NIK 3519123456789012');
    expect(db.eskalasi.upsert.mock.calls[0][0]).toMatchObject({
      where: { percakapan_id: 9 },
      update: {},
      create: {
        percakapan_id: 9,
        ringkasan: 'Pelayanan buruk NIK [nomor disamarkan]',
        status: 'baru',
      },
    });
  });

  it('ringkasan paling panjang 300 karakter', () => {
    expect(ringkas('x'.repeat(300))).toHaveLength(300);
    const panjang = ringkas('x'.repeat(500));
    expect(panjang).toHaveLength(300);
    expect(panjang.endsWith('…')).toBe(true);
    // Nomor di batas potongan tetap disamarkan karena disamarkan sebelum dipotong.
    expect(ringkas(`${'x'.repeat(290)} 3519123456789012`)).not.toMatch(/\d/);
  });
});

describe('GET /eskalasi', () => {
  it('bawaan status baru, terlama dulu, NIK disamarkan', async () => {
    const res = await ambil();
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([
      {
        id: 5,
        ringkasan: 'Antrean kantor terlalu lama',
        status: 'baru',
        ditangani_pada: null,
        pertanyaan: 'Antrean kantor terlalu lama, NIK saya [nomor disamarkan]',
        jawaban: 'Keluhan Anda kami teruskan ke Pengurus.',
        dibuat_pada: '2026-11-25T03:00:00.000Z',
        anggota: { kode_anggota: 'AG-0001', nama: 'Budi Contoh' },
        ditangani_oleh: null,
      },
    ]);
    const arg = db.eskalasi.findMany.mock.calls[0][0];
    expect(arg.where).toEqual({ status: 'baru' });
    expect(arg.orderBy).toEqual({ id: 'asc' });
    expect(JSON.stringify(arg.select)).not.toMatch(/nik|ktp_berkas/);
  });

  it('yang sudah ditindaklanjuti: terbaru ditangani dulu', async () => {
    await ambil('?status=ditindaklanjuti');
    expect(db.eskalasi.findMany.mock.calls[0][0].orderBy[0]).toEqual({ ditangani_pada: 'desc' });
  });

  it('status tidak dikenal → 400; anggota & pemilik → 403; tanpa token → 401', async () => {
    expect((await ambil('?status=selesai')).status).toBe(400);
    expect((await ambil('', 'anggota')).status).toBe(403);
    expect((await ambil('', 'pemilik')).status).toBe(403);
    expect((await request(app).get('/api/v1/eskalasi')).status).toBe(401);
  });
});

describe('PATCH /eskalasi/:id', () => {
  it('tandai → status, penangan, dan waktunya tersimpan', async () => {
    const res = await tandai(5);
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      id: 5,
      status: 'ditindaklanjuti',
      ditangani_oleh: 'pengurus01',
    });
    expect(db.eskalasi.updateMany).toHaveBeenCalledWith({
      where: { id: 5, status: 'baru' },
      data: {
        status: 'ditindaklanjuti',
        ditangani_oleh: 7,
        ditangani_pada: expect.any(Date),
      },
    });
  });

  it('sudah ditindaklanjuti → 409; tidak ada → 404', async () => {
    db.eskalasi.updateMany.mockResolvedValue({ count: 0 });
    expect((await tandai(5)).status).toBe(409);
    db.eskalasi.findUnique.mockResolvedValue(null);
    expect((await tandai(99)).status).toBe(404);
  });

  it('body salah atau id bukan angka → 400; anggota & pemilik → 403', async () => {
    expect((await tandai(5, {})).status).toBe(400);
    expect((await tandai(5, { status: 'baru' })).status).toBe(400);
    expect((await tandai('abc')).status).toBe(400);
    expect((await tandai(5, undefined, 'anggota')).status).toBe(403);
    expect((await tandai(5, undefined, 'pemilik')).status).toBe(403);
    expect(db.eskalasi.updateMany).not.toHaveBeenCalled();
  });
});
