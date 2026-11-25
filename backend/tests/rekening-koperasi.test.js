/** Tes kelola rekening tujuan transfer (FR-50, BR-27). Prisma tiruan. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  rekeningKoperasi: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
  },
  buktiPembayaran: { count: vi.fn() },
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
const kirim = (metode, path, body, peran = 'pengurus') =>
  request(app)
    [metode](`/api/v1/rekening-koperasi${path}`)
    .set('Authorization', token(peran))
    .send(body);
const galatPrisma = (code) => Object.assign(new Error(code), { code });

const rekening = {
  id: 3,
  nama_bank: 'Bank Contoh',
  nomor_rekening: '1234567890',
  atas_nama: 'KSP Cempaka (CONTOH)',
  aktif: true,
};
const isian = {
  nama_bank: 'Bank Contoh',
  nomor_rekening: '1234567890',
  atas_nama: 'KSP Cempaka (CONTOH)',
};

beforeEach(() => {
  vi.clearAllMocks();
  db.$transaction.mockImplementation((fn) => fn(db));
  db.rekeningKoperasi.create.mockResolvedValue(rekening);
  db.rekeningKoperasi.update.mockResolvedValue(rekening);
  db.rekeningKoperasi.findUnique.mockResolvedValue(rekening);
  db.rekeningKoperasi.delete.mockResolvedValue({});
  db.buktiPembayaran.count.mockResolvedValue(0);
  db.jejakAudit.create.mockResolvedValue({});
  db.$queryRaw.mockResolvedValue([{ id: 3 }, { id: 4 }]); // rekening aktif (terkunci)
});
const jejak = () => db.jejakAudit.create.mock.calls.map(([a]) => a.data);

describe('POST /rekening-koperasi', () => {
  it('tambah → 201, isian dirapikan', async () => {
    const res = await kirim('post', '', { ...isian, nama_bank: '  Bank Contoh ' });
    expect(res.status).toBe(201);
    expect(res.body.data).toEqual(rekening);
    expect(db.rekeningKoperasi.create.mock.calls[0][0].data).toEqual(isian);
    expect(jejak()).toEqual([
      {
        entitas: 'RekeningKoperasi',
        entitas_id: 3,
        aksi: 'tambah',
        nilai_lama: null,
        nilai_baru: JSON.stringify(rekening),
        pelaku_id: 7,
        ip: expect.any(String),
      },
    ]);
  });

  it('bank + nomor sudah ada → 409', async () => {
    db.rekeningKoperasi.create.mockRejectedValue(galatPrisma('P2002'));
    const res = await kirim('post', '', isian);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/sudah terdaftar/);
  });

  it.each([
    [{ ...isian, nomor_rekening: '12-34' }, 'nomor_rekening'],
    [{ ...isian, nomor_rekening: '1234' }, 'nomor_rekening'],
    [{ nama_bank: 'BRI', nomor_rekening: '1234567890' }, 'atas_nama'],
    [{ ...isian, nama_bank: '' }, 'nama_bank'],
  ])('body %j → 400 di %s', async (body, field) => {
    const res = await kirim('post', '', body);
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.field)).toContain(field);
    expect(db.rekeningKoperasi.create).not.toHaveBeenCalled();
  });

  it('anggota dan pemilik → 403, tanpa token → 401', async () => {
    expect((await kirim('post', '', isian, 'anggota')).status).toBe(403);
    expect((await kirim('post', '', isian, 'pemilik')).status).toBe(403);
    expect((await request(app).post('/api/v1/rekening-koperasi').send(isian)).status).toBe(401);
  });
});

describe('PUT /rekening-koperasi/:id', () => {
  it('nonaktifkan saja → 200, diubah_pada diperbarui', async () => {
    db.rekeningKoperasi.update.mockResolvedValue({ ...rekening, aktif: false });
    const res = await kirim('put', '/3', { aktif: false });
    expect(res.status).toBe(200);
    expect(res.body.data.aktif).toBe(false);
    const arg = db.rekeningKoperasi.update.mock.calls[0][0];
    expect(arg.where).toEqual({ id: 3 });
    expect(arg.data).toMatchObject({ aktif: false });
    expect(arg.data.diubah_pada).toBeInstanceOf(Date);
    expect(jejak()).toMatchObject([
      { aksi: 'ubah', nilai_lama: '{"aktif":true}', nilai_baru: '{"aktif":false}' },
    ]);
  });

  it('BR-27: rekening aktif terakhir tidak bisa dinonaktifkan → 409', async () => {
    db.$queryRaw.mockResolvedValue([{ id: 3 }]);
    const res = await kirim('put', '/3', { aktif: false });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/Minimal satu rekening harus aktif/);
    expect(db.$queryRaw.mock.calls[0][0].join('?')).toMatch(/UPDLOCK, HOLDLOCK\) WHERE aktif = 1/);
    expect(db.rekeningKoperasi.update).not.toHaveBeenCalled();
  });

  it('sudah dipakai bukti: nomor tidak boleh diganti (409), status aktif boleh', async () => {
    db.buktiPembayaran.count.mockResolvedValue(1);
    const res = await kirim('put', '/3', { ...isian, nomor_rekening: '8800112233' });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/hanya status aktif/);
    expect(db.rekeningKoperasi.update).not.toHaveBeenCalled();
    // Formulir mengirim semua kolom; yang sama dengan nilai lama tidak dianggap berubah.
    expect((await kirim('put', '/3', { ...isian, aktif: false })).status).toBe(200);
    expect(db.rekeningKoperasi.update.mock.calls[0][0].data).toEqual({
      aktif: false,
      diubah_pada: expect.any(Date),
    });
  });

  it('tidak ada yang berubah → 200 tanpa simpan & tanpa jejak', async () => {
    expect((await kirim('put', '/3', { ...isian, aktif: true })).status).toBe(200);
    expect(db.rekeningKoperasi.update).not.toHaveBeenCalled();
    expect(db.jejakAudit.create).not.toHaveBeenCalled();
  });

  it('body kosong → 400; id tidak ada → 404; jadi ganda → 409; anggota → 403', async () => {
    expect((await kirim('put', '/3', {})).status).toBe(400);
    db.rekeningKoperasi.findUnique.mockResolvedValueOnce(null);
    expect((await kirim('put', '/99', { aktif: true })).status).toBe(404);
    db.rekeningKoperasi.update.mockRejectedValueOnce(galatPrisma('P2002'));
    expect((await kirim('put', '/3', { nomor_rekening: '8800112233' })).status).toBe(409);
    expect((await kirim('put', '/3', { aktif: false }, 'anggota')).status).toBe(403);
  });
});

describe('DELETE /rekening-koperasi/:id', () => {
  it('belum dipakai → 200 dan terhapus', async () => {
    const res = await kirim('delete', '/3');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ id: 3 });
    expect(db.buktiPembayaran.count.mock.calls[0][0].where).toEqual({ rekening_tujuan_id: 3 });
    expect(db.rekeningKoperasi.delete).toHaveBeenCalledWith({ where: { id: 3 } });
    expect(jejak()).toMatchObject([
      { aksi: 'hapus', nilai_lama: JSON.stringify(rekening), nilai_baru: null },
    ]);
  });

  it('BR-27: rekening aktif terakhir tidak bisa dihapus; yang nonaktif boleh', async () => {
    db.$queryRaw.mockResolvedValue([{ id: 3 }]);
    expect((await kirim('delete', '/3')).status).toBe(409);
    expect(db.rekeningKoperasi.delete).not.toHaveBeenCalled();
    db.rekeningKoperasi.findUnique.mockResolvedValue({ ...rekening, aktif: false });
    db.$queryRaw.mockResolvedValue([{ id: 4 }]);
    expect((await kirim('delete', '/3')).status).toBe(200);
  });

  it('sudah dipakai bukti transfer → 409, tidak dihapus', async () => {
    db.buktiPembayaran.count.mockResolvedValue(2);
    const res = await kirim('delete', '/3');
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('Rekening sudah dipakai, nonaktifkan saja.');
    expect(db.rekeningKoperasi.delete).not.toHaveBeenCalled();
  });

  it('tidak ada → 404; id bukan angka → 400; anggota → 403', async () => {
    db.rekeningKoperasi.findUnique.mockResolvedValue(null);
    expect((await kirim('delete', '/99')).status).toBe(404);
    expect((await kirim('delete', '/abc')).status).toBe(400);
    expect((await kirim('delete', '/3', undefined, 'anggota')).status).toBe(403);
  });
});

describe('GET /rekening-koperasi setelah dinonaktifkan', () => {
  it('anggota hanya menerima yang aktif, pengurus semua', async () => {
    db.rekeningKoperasi.findMany.mockResolvedValue([]);
    await kirim('get', '', undefined, 'anggota');
    await kirim('get', '');
    expect(db.rekeningKoperasi.findMany.mock.calls.map(([a]) => a.where)).toEqual([
      { aktif: true },
      {},
    ]);
  });
});
