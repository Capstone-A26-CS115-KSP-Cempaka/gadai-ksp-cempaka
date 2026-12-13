/** Tes review pengajuan oleh pengurus (FR-35, BR-11, BR-13). Prisma diganti tiruan. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  pengajuanGadai: {
    findMany: vi.fn(),
    findUnique: vi.fn(),
    updateMany: vi.fn(),
    count: vi.fn(),
    groupBy: vi.fn(),
    aggregate: vi.fn(),
  },
  parameterGadai: { findMany: vi.fn() },
  jejakAudit: { create: vi.fn() },
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));
// Kedaluwarsa otomatis dites terpisah di pengajuan-kedaluwarsa.test.js.
vi.mock('../src/modules/pengajuan/pengajuan.kedaluwarsa.js', () => ({
  tandaiKedaluwarsa: vi.fn(),
}));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { batasKedatangan } = await import('../src/modules/pengajuan/pengajuan.pengurus.js');

const app = createApp();
const token = (peran) =>
  `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const KODE = 'PG-2611-0001';
const baris = {
  id: 12,
  kode: KODE,
  status: 'diterima',
  jumlah: 1,
  nilai_acuan_snap: 5_500_000n,
  persen_snap: 80,
  pinjaman_min: 3_960_000n,
  pinjaman_maks: 4_400_000n,
  pinjaman_diminta: 4_000_000n,
  estimasi_bunga: 88_000n,
  jenis_barang: { nama: 'Laptop' },
  merek: { nama: 'Asus' },
  transaksi: null,
  anggota: { kode_anggota: 'AG-2611-0001', nama_sesuai_ktp: 'Budi' },
};
const review = (body, peran = 'pengurus') =>
  request(app)
    .patch(`/api/v1/pengajuan/${KODE}/review`)
    .set('Authorization', token(peran))
    .send(body);

beforeEach(() => {
  vi.clearAllMocks();
  db.pengajuanGadai.findUnique.mockResolvedValue(baris);
  db.parameterGadai.findMany.mockResolvedValue([{ kunci: 'batas_kedatangan_hari', nilai: '7' }]);
});

describe('PATCH /pengajuan/:kode/review', () => {
  it('terima → diterima + batas kedatangan, peninjau tercatat', async () => {
    db.pengajuanGadai.updateMany.mockResolvedValue({ count: 1 });
    const res = await review({ aksi: 'terima' });
    expect(res.status).toBe(200);
    expect(res.body.anggota.nama_sesuai_ktp).toBe('Budi');
    const arg = db.pengajuanGadai.updateMany.mock.calls[0][0];
    expect(arg.where).toEqual({ kode: KODE, status: 'diajukan' });
    expect(arg.data).toMatchObject({ status: 'diterima', ditinjau_oleh: 7 });
    expect(arg.data.batas_kedatangan).toBeInstanceOf(Date);
    // FR-31: review tercatat di jejak audit.
    expect(db.jejakAudit.create.mock.calls[0][0].data).toMatchObject({
      entitas: 'PengajuanGadai',
      entitas_id: 12,
      aksi: 'review_terima',
      nilai_lama: JSON.stringify({ status: 'diajukan' }),
      pelaku_id: 7,
    });
  });

  it('batas kedatangan mengikuti parameter batas_kedatangan_hari', async () => {
    db.parameterGadai.findMany.mockResolvedValue([{ kunci: 'batas_kedatangan_hari', nilai: '3' }]);
    db.pengajuanGadai.updateMany.mockResolvedValue({ count: 1 });
    await review({ aksi: 'terima' });
    const { diterima_pada, batas_kedatangan } = db.pengajuanGadai.updateMany.mock.calls[0][0].data;
    expect(batas_kedatangan).toEqual(batasKedatangan(diterima_pada, 3));
  });

  it('tolak dengan alasan → ditolak tahap review', async () => {
    db.pengajuanGadai.updateMany.mockResolvedValue({ count: 1 });
    expect((await review({ aksi: 'tolak', alasan: 'Foto barang buram' })).status).toBe(200);
    expect(db.pengajuanGadai.updateMany.mock.calls[0][0].data).toMatchObject({
      status: 'ditolak',
      alasan_tolak: 'Foto barang buram',
      tahap_tolak: 'review',
    });
    expect(db.jejakAudit.create.mock.calls[0][0].data).toMatchObject({
      aksi: 'review_tolak',
      nilai_baru: JSON.stringify({ status: 'ditolak', alasan: 'Foto barang buram' }),
    });
  });

  it('tolak tanpa alasan → 400', async () => {
    const res = await review({ aksi: 'tolak' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDASI_GAGAL');
    expect(db.pengajuanGadai.updateMany).not.toHaveBeenCalled();
  });

  it('aksi tidak dikenal → 400', async () => {
    expect((await review({ aksi: 'mungkin' })).status).toBe(400);
  });

  it('status sudah final → 409', async () => {
    db.pengajuanGadai.updateMany.mockResolvedValue({ count: 0 });
    db.pengajuanGadai.findUnique.mockResolvedValue({ status: 'dibatalkan' });
    const res = await review({ aksi: 'terima' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('KONFLIK');
  });

  it('kode tidak ada → 404', async () => {
    db.pengajuanGadai.updateMany.mockResolvedValue({ count: 0 });
    db.pengajuanGadai.findUnique.mockResolvedValue(null);
    expect((await review({ aksi: 'terima' })).status).toBe(404);
  });

  it('anggota tidak boleh review → 403', async () => {
    expect((await review({ aksi: 'terima' }, 'anggota')).status).toBe(403);
  });
});

describe('GET /pengajuan (pengurus)', () => {
  it('pemilik boleh melihat daftar (hanya baca), tetapi tidak detail atau review', async () => {
    db.pengajuanGadai.findMany.mockResolvedValue([]);
    const daftar = await request(app)
      .get('/api/v1/pengajuan')
      .set('Authorization', token('pemilik'));
    expect(daftar.status).toBe(200);
    const detail = await request(app)
      .get(`/api/v1/pengajuan/${KODE}`)
      .set('Authorization', token('pemilik'));
    expect(detail.status).toBe(403);
    expect((await review({ aksi: 'terima' }, 'pemilik')).status).toBe(403);
  });

  it('semua pengajuan dengan filter status', async () => {
    db.pengajuanGadai.findMany.mockResolvedValue([baris]);
    const res = await request(app)
      .get('/api/v1/pengajuan?status=diajukan')
      .set('Authorization', token('pengurus'));
    expect(res.status).toBe(200);
    expect(res.body.pengajuan[0].pinjaman_diminta).toBe(4_000_000);
    expect(db.pengajuanGadai.findMany.mock.calls[0][0].where).toEqual({ status: 'diajukan' });
  });
});

describe('GET /pengajuan per halaman (sama dengan Pemantauan)', () => {
  const ambil = (q, peran = 'pengurus') =>
    request(app).get(`/api/v1/pengajuan${q}`).set('Authorization', token(peran));

  it('halaman 2: skip/take, urut terlama, meta + jumlah per tab', async () => {
    db.pengajuanGadai.count.mockImplementation(async ({ where }) =>
      where.batas_kedatangan ? 2 : 45,
    );
    db.pengajuanGadai.findMany.mockResolvedValue([baris]);
    db.pengajuanGadai.groupBy.mockResolvedValue([
      { status: 'diajukan', _count: { _all: 45 } },
      { status: 'ditolak', _count: { _all: 3 } },
      { status: 'dibatalkan', _count: { _all: 1 } },
    ]);
    const res = await ambil('?status=diajukan&urut=terlama&page=2');
    expect(res.status).toBe(200);
    const arg = db.pengajuanGadai.findMany.mock.calls[0][0];
    expect(arg).toMatchObject({
      where: { status: 'diajukan' },
      orderBy: [{ diajukan_pada: 'asc' }, { id: 'asc' }],
      skip: 20,
      take: 20,
    });
    expect(res.body.pengajuan).toHaveLength(1);
    expect(res.body.meta).toEqual({
      page: 2,
      limit: 20,
      total: 45,
      total_halaman: 3,
      jumlah: {
        diajukan: 45,
        diterima: 0,
        ditolak: 3,
        dibatalkan: 1,
        kedaluwarsa: 0,
        selesai: 0,
        akan_kedaluwarsa: 2,
        ditolak_dibatalkan: 4,
      },
    });
    // Angka tab tidak ikut tersaring status/cari.
    expect(db.pengajuanGadai.groupBy.mock.calls[0][0].where).toBeUndefined();
  });

  it('cari (% _ [ apa adanya), jenis, dan tab Ditolak / Dibatalkan', async () => {
    db.pengajuanGadai.count.mockResolvedValue(0);
    db.pengajuanGadai.findMany.mockResolvedValue([]);
    db.pengajuanGadai.groupBy.mockResolvedValue([]);
    const res = await ambil('?status=ditolak_dibatalkan&cari=50%25&jenis_barang_id=3&page=1');
    expect(res.status).toBe(200);
    expect(res.body.meta.total_halaman).toBe(1);
    const kata = { contains: '50[%]' };
    expect(db.pengajuanGadai.findMany.mock.calls[0][0].where).toEqual({
      status: { in: ['ditolak', 'dibatalkan'] },
      jenis_barang_id: 3,
      OR: [
        { kode: kata },
        { nama_barang_snap: kata },
        { anggota: { nama_sesuai_ktp: kata } },
        { anggota: { kode_anggota: kata } },
      ],
    });
  });

  it('tanpa page tetap semua baris tanpa meta (pemanggil lama)', async () => {
    db.pengajuanGadai.findMany.mockResolvedValue([baris]);
    const res = await ambil('');
    expect(res.body.meta).toBeUndefined();
    expect(db.pengajuanGadai.findMany.mock.calls[0][0].take).toBeUndefined();
    expect(db.pengajuanGadai.count).not.toHaveBeenCalled();
  });

  it('?bulan= (pemilik): hanya bulan itu menurut WIB + bulan_pertama', async () => {
    db.pengajuanGadai.findMany.mockResolvedValue([baris]);
    db.pengajuanGadai.aggregate.mockResolvedValue({
      _min: { diajukan_pada: new Date('2021-10-31T17:30:00Z') },
    });
    const res = await ambil('?bulan=2026-12', 'pemilik');
    expect(res.status).toBe(200);
    // 1 Des 00.00 WIB = 30 Nov 17.00 UTC; 1 Jan 00.00 WIB = 31 Des 17.00 UTC.
    expect(db.pengajuanGadai.findMany.mock.calls[0][0].where).toEqual({
      diajukan_pada: {
        gte: new Date('2026-11-30T17:00:00Z'),
        lt: new Date('2026-12-31T17:00:00Z'),
      },
    });
    expect(res.body.pengajuan).toHaveLength(1);
    // 31 Okt 17.30 UTC = 1 Nov 00.30 WIB.
    expect(res.body.bulan_pertama).toBe('2021-11');
  });

  it.each([
    '?page=0',
    '?limit=101',
    '?urut=acak',
    '?status=semua',
    '?bulan=2026-13',
    '?bulan=12-2026',
  ])('%s → 400', async (q) => expect((await ambil(q)).status).toBe(400));
});

describe('BR-13 batas kedatangan', () => {
  it('diterima 22 Nov 10.00 WIB → 29 Nov 23.59 WIB', () =>
    expect(batasKedatangan(new Date('2026-11-22T03:00:00Z'), 7).toISOString()).toBe(
      '2026-11-29T16:59:59.000Z',
    ));
  it('diterima 22 Nov 23.30 WIB (16.30 UTC) masih dihitung tanggal 22 WIB', () =>
    expect(batasKedatangan(new Date('2026-11-22T16:30:00Z'), 7).toISOString()).toBe(
      '2026-11-29T16:59:59.000Z',
    ));
  it('diterima 23 Nov 00.30 WIB (22 Nov 17.30 UTC) → 30 Nov', () =>
    expect(batasKedatangan(new Date('2026-11-22T17:30:00Z'), 7).toISOString()).toBe(
      '2026-11-30T16:59:59.000Z',
    ));
});
