/** Tes parameter gadai & persentase pinjaman per jenis barang (FR-05). Prisma tiruan. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  parameterGadai: { findMany: vi.fn(), findUnique: vi.fn(), upsert: vi.fn() },
  jenisBarang: { findMany: vi.fn(), update: vi.fn() },
  jejakAudit: { create: vi.fn() },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { PARAMETER } = await import('../src/modules/parameter/parameter.validation.js');
const { PARAMETER_GADAI, JENIS_BARANG } = await import('../prisma/seed-data.js');

const app = createApp();
const token = (peran) =>
  `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const ambil = (peran) => request(app).get('/api/v1/parameter').set('Authorization', token(peran));
const ubah = (path, body, peran = 'pengurus') =>
  request(app).put(`/api/v1/parameter/${path}`).set('Authorization', token(peran)).send(body);

const isi = Object.entries(PARAMETER_GADAI).map(([kunci, nilai]) => ({ kunci, nilai }));
const audit = () => db.jejakAudit.create.mock.calls.map(([a]) => a.data);

beforeEach(() => {
  vi.clearAllMocks();
  db.$transaction.mockImplementation((fn) => fn(db));
  db.$queryRaw.mockResolvedValue(isi);
  db.parameterGadai.findUnique.mockImplementation(async ({ where }) => ({
    kunci: where.kunci,
    nilai: '2.5',
    diubah_pada: new Date('2026-11-25T03:00:00Z'),
    pengubah: { username: 'pengurus01' },
  }));
});

describe('GET /parameter', () => {
  beforeEach(() => {
    db.parameterGadai.findMany.mockResolvedValue(
      isi
        .filter((p) => p.kunci !== 'hari_tinjau_harga')
        .map((p) => ({ ...p, diubah_pada: new Date(), pengubah: { username: 'pengurus01' } })),
    );
    db.jenisBarang.findMany.mockResolvedValue([
      { id: 2, nama: 'Laptop', persen_pinjaman_maks: '80', aktif: true },
    ]);
  });

  it('pengurus dan pemilik melihat semua; angka, rentang, dan yang belum diisi null', async () => {
    expect((await ambil('pemilik')).status).toBe(200);
    const { data } = (await ambil('pengurus')).body;
    expect(data.parameter).toHaveLength(11);
    expect(data.parameter[0]).toMatchObject({
      kunci: 'bunga_persen',
      nilai: 2,
      min: 0.1,
      maks: 10,
      diubah_oleh: 'pengurus01',
    });
    expect(data.parameter.at(-1)).toMatchObject({ kunci: 'hari_tinjau_harga', nilai: null });
    expect(data.jenis_barang[0].persen_pinjaman_maks).toBe(80);
  });

  it('anggota → 403, tanpa token → 401', async () => {
    expect((await ambil('anggota')).status).toBe(403);
    expect((await request(app).get('/api/v1/parameter')).status).toBe(401);
  });
});

describe('PUT /parameter/:kunci', () => {
  it('ubah → tersimpan sebagai teks, pengubah dan jejak audit tercatat', async () => {
    const res = await ubah('bunga_persen', { nilai: 2.5 });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ kunci: 'bunga_persen', nilai: 2.5 });
    expect(db.$queryRaw.mock.calls[0][0].join('?')).toContain('UPDLOCK');
    const { update, create } = db.parameterGadai.upsert.mock.calls[0][0];
    expect(update).toMatchObject({ nilai: '2.5', diubah_oleh: 7, diubah_pada: expect.any(Date) });
    expect(create.kunci).toBe('bunga_persen');
    expect(audit()).toMatchObject([
      {
        entitas: 'ParameterGadai',
        entitas_id: 0,
        aksi: 'ubah',
        nilai_lama: '{"bunga_persen":2}',
        nilai_baru: '{"bunga_persen":2.5}',
        pelaku_id: 7,
      },
    ]);
  });

  it('nilai sama → 200 tanpa simpan dan tanpa audit', async () => {
    expect((await ubah('bunga_persen', { nilai: 2 })).status).toBe(200);
    expect(db.parameterGadai.upsert).not.toHaveBeenCalled();
    expect(audit()).toEqual([]);
  });

  it('parameter yang belum ada barisnya bisa diisi, nilai_lama null', async () => {
    db.$queryRaw.mockResolvedValue([]);
    expect((await ubah('hari_tinjau_harga', { nilai: 60 })).status).toBe(200);
    expect(audit()[0]).toMatchObject({ nilai_lama: null, nilai_baru: '{"hari_tinjau_harga":60}' });
  });

  it.each([
    ['bunga_persen', 0],
    ['bunga_persen', -2],
    ['bunga_persen', 10.01],
    ['bunga_persen', 2.555],
    ['bunga_persen', 'dua'],
    ['bunga_persen', null],
    ['masa_gadai_bulan', 2.5],
    ['batas_lelang_bulan', 1],
    ['batas_kedatangan_hari', 0],
    ['faktor_pinjaman_min', 1.1],
    ['faktor_grade_a', 85],
    ['maks_pengajuan_aktif', 11],
  ])('%s = %j → 400 di nilai', async (kunci, nilai) => {
    const res = await ubah(kunci, { nilai });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('nilai');
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('faktor grade harus A ≥ B ≥ C', async () => {
    expect((await ubah('faktor_grade_b', { nilai: 0.6 })).status).toBe(400); // C = 0,7
    expect((await ubah('faktor_grade_a', { nilai: 0.8 })).status).toBe(400); // B = 0,85
    expect(db.parameterGadai.upsert).not.toHaveBeenCalled();
    expect((await ubah('faktor_grade_c', { nilai: 0.85 })).status).toBe(200); // sama boleh
  });

  it('kunci tidak dikenal → 400; body kosong → 400', async () => {
    expect((await ubah('rahasia', { nilai: 1 })).status).toBe(400);
    expect((await ubah('bunga_persen', {})).status).toBe(400);
  });

  it('pemilik dan anggota → 403', async () => {
    expect((await ubah('bunga_persen', { nilai: 3 }, 'pemilik')).status).toBe(403);
    expect((await ubah('bunga_persen', { nilai: 3 }, 'anggota')).status).toBe(403);
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});

describe('PUT /parameter/persen-pinjaman/:id', () => {
  beforeEach(() => {
    db.$queryRaw.mockResolvedValue([{ persen: '80' }]);
    db.jenisBarang.update.mockImplementation(async ({ where, data }) => ({
      id: where.id,
      nama: 'Laptop',
      aktif: true,
      ...data,
    }));
  });

  it('ubah → tersimpan + jejak audit', async () => {
    const res = await ubah('persen-pinjaman/2', { persen: 75 });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ id: 2, persen_pinjaman_maks: 75 });
    expect(audit()).toMatchObject([
      {
        entitas: 'JenisBarang',
        entitas_id: 2,
        nilai_lama: '{"persen_pinjaman_maks":80}',
        nilai_baru: '{"persen_pinjaman_maks":75}',
        pelaku_id: 7,
      },
    ]);
  });

  it('nilai sama → tanpa audit', async () => {
    expect((await ubah('persen-pinjaman/2', { persen: 80 })).status).toBe(200);
    expect(audit()).toEqual([]);
  });

  it.each([[69.99], [85.01], [75.555], ['x']])('persen %j → 400', async (persen) => {
    expect((await ubah('persen-pinjaman/2', { persen })).status).toBe(400);
    expect(db.jenisBarang.update).not.toHaveBeenCalled();
  });

  it('jenis tidak ada → 404; id bukan angka → 400; pemilik & anggota → 403', async () => {
    db.$queryRaw.mockResolvedValue([]);
    expect((await ubah('persen-pinjaman/99', { persen: 80 })).status).toBe(404);
    expect((await ubah('persen-pinjaman/abc', { persen: 80 })).status).toBe(400);
    expect((await ubah('persen-pinjaman/2', { persen: 80 }, 'pemilik')).status).toBe(403);
    expect((await ubah('persen-pinjaman/2', { persen: 80 }, 'anggota')).status).toBe(403);
  });
});

it('nilai bawaan seed berada di dalam rentang', () => {
  expect(Object.keys(PARAMETER_GADAI).sort()).toEqual(Object.keys(PARAMETER).sort());
  for (const [k, v] of Object.entries(PARAMETER_GADAI)) {
    expect(Number(v)).toBeGreaterThanOrEqual(PARAMETER[k].min);
    expect(Number(v)).toBeLessThanOrEqual(PARAMETER[k].maks);
  }
  for (const j of JENIS_BARANG) expect(j.persen >= 70 && j.persen <= 85).toBe(true);
});
