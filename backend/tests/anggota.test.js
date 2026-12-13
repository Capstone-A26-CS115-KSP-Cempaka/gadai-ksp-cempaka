import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  findUnique: vi.fn(),
  findFirst: vi.fn(),
  findMany: vi.fn(),
  count: vi.fn(),
  update: vi.fn(),
}));
const audit = vi.hoisted(() => ({ create: vi.fn() }));
const lain = vi.hoisted(() => ({
  transaksiGadai: { groupBy: vi.fn(), findMany: vi.fn(), count: vi.fn() },
  pengajuanGadai: { findMany: vi.fn(), count: vi.fn() },
  pembayaranBunga: { findMany: vi.fn(), count: vi.fn() },
}));
vi.mock('../src/lib/prisma.js', () => ({
  prisma: {
    anggota: db,
    jejakAudit: audit,
    ...lain,
    $transaction: (fn) => fn({ anggota: db, jejakAudit: audit }),
  },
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

describe('GET /anggota (kolom gadai aktif)', () => {
  it('jumlah gadai aktif dari _count, _count tidak ikut terkirim', async () => {
    db.findMany.mockResolvedValue([{ id: 1, nama_sesuai_ktp: 'Budi', _count: { transaksi: 2 } }]);
    const res = await request(app)
      .get('/api/v1/anggota?status_akun=aktif')
      .set('Authorization', token('pengurus'));
    expect(res.body.data).toEqual([{ id: 1, nama_sesuai_ktp: 'Budi', gadai_aktif: 2 }]);
    expect(db.findMany.mock.calls[0][0].select._count).toEqual({
      select: { transaksi: { where: { status: 'gadai_aktif' } } },
    });
  });
});

describe('GET /anggota per halaman (sama dengan Pemantauan)', () => {
  const ambil = (q, peran = 'pengurus') =>
    request(app).get(`/api/v1/anggota${q}`).set('Authorization', token(peran));

  it('dengan page → data + meta, skip/take sesuai halaman, urutan stabil', async () => {
    db.count.mockResolvedValue(45);
    db.findMany.mockResolvedValue([{ id: 21, nama_sesuai_ktp: 'Budi', _count: { transaksi: 1 } }]);
    const res = await ambil('?status_akun=aktif&page=2&limit=20');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: [{ id: 21, nama_sesuai_ktp: 'Budi', gadai_aktif: 1 }],
      meta: { page: 2, limit: 20, total: 45, total_halaman: 3 },
    });
    const arg = db.findMany.mock.calls[0][0];
    expect(arg).toMatchObject({ skip: 20, take: 20 });
    expect(arg.orderBy).toEqual([{ dibuat_pada: 'asc' }, { id: 'asc' }]);
    expect(db.count.mock.calls[0][0].where).toEqual(arg.where);
  });

  it('limit bawaan 20; kosong → total_halaman tetap 1', async () => {
    db.count.mockResolvedValue(0);
    db.findMany.mockResolvedValue([]);
    const res = await ambil('?status_akun=aktif&page=1');
    expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 0, total_halaman: 1 });
  });

  it('cari nama/kode anggota, wildcard dicari apa adanya, ikut di total', async () => {
    db.count.mockResolvedValue(0);
    db.findMany.mockResolvedValue([]);
    await ambil('?status_akun=aktif&page=1&cari=%20bu_di%20');
    const where = {
      status_akun: 'aktif',
      OR: [
        { nama_sesuai_ktp: { contains: 'bu[_]di' } },
        { kode_anggota: { contains: 'bu[_]di' } },
        { kode_pendaftaran: { contains: 'bu[_]di' } },
      ],
    };
    expect(db.findMany.mock.calls[0][0].where).toEqual(where);
    expect(db.count.mock.calls[0][0].where).toEqual(where);
  });

  it('urut=terbaru → tanggal daftar menurun; nilai lain → 400', async () => {
    db.count.mockResolvedValue(0);
    db.findMany.mockResolvedValue([]);
    await ambil('?status_akun=menunggu&page=1&urut=terbaru');
    expect(db.findMany.mock.calls[0][0].orderBy).toEqual([{ dibuat_pada: 'desc' }, { id: 'desc' }]);
    expect((await ambil('?page=1&urut=acak')).status).toBe(400);
  });

  it('tanpa page tetap semua baris (array) tanpa meta, cari tetap berlaku', async () => {
    db.findMany.mockResolvedValue([]);
    const res = await ambil('?status_akun=aktif&cari=budi');
    expect(res.body).toEqual({ data: [] });
    const arg = db.findMany.mock.calls[0][0];
    expect(arg.skip).toBeUndefined();
    expect(arg.take).toBeUndefined();
    expect(db.count).not.toHaveBeenCalled();
  });

  it('page/limit tidak valid → 400', async () => {
    for (const q of ['?page=0', '?page=abc', '?page=1&limit=101', '?page=1&limit=0']) {
      expect((await ambil(q)).status).toBe(400);
    }
  });

  it('pemilik: per halaman juga tanpa data pribadi', async () => {
    db.count.mockResolvedValue(1);
    db.findMany.mockResolvedValue([
      { id: 1, nama_sesuai_ktp: 'Budi', nik_tersamar: '3519****', _count: { transaksi: 0 } },
    ]);
    const res = await ambil('?status_akun=aktif&page=1', 'pemilik');
    expect(res.body.data).toEqual([{ id: 1, nama_sesuai_ktp: 'Budi', gadai_aktif: 0 }]);
    expect(res.body.meta.total).toBe(1);
  });
});

describe('GET /anggota/:id/profil', () => {
  const profil = (peran = 'pengurus') =>
    request(app).get('/api/v1/anggota/1/profil').set('Authorization', token(peran));
  const gadai = (kode, status, pinjaman) => ({
    kode,
    nama_barang_snap: 'Laptop Asus',
    pinjaman_disetujui: BigInt(pinjaman),
    tanggal_gadai: new Date('2026-10-01T03:00:00Z'),
    jatuh_tempo: new Date('2026-11-01T00:00:00Z'),
    tanggal_tebus: null,
    tanggal_lelang: null,
    status,
  });

  it('statistik dari hitungan, barang aktif, dan akun; tanpa memuat riwayat; NIK tersamar', async () => {
    db.findUnique.mockResolvedValue({
      id: 1,
      kode_anggota: 'AG-0001',
      nama_sesuai_ktp: 'Budi',
      nik_tersamar: '3201********0001',
      status_akun: 'aktif',
      pengguna: { username: 'budi.santoso' },
      verifikator: { username: 'pengurus01' },
    });
    lain.transaksiGadai.groupBy.mockResolvedValue([
      { status: 'gadai_aktif', _count: { _all: 1 }, _sum: { pinjaman_disetujui: 3_500_000n } },
      { status: 'ditebus', _count: { _all: 2 }, _sum: { pinjaman_disetujui: 4_000_000n } },
    ]);
    lain.transaksiGadai.findMany.mockResolvedValue([
      gadai('GD-2610-0002', 'gadai_aktif', 3_500_000),
    ]);
    const res = await profil();
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.statistik).toEqual({
      gadai_aktif: 1,
      total_gadai: 3,
      ditebus: 2,
      pokok_aktif: 3_500_000,
    });
    expect(d.username).toBe('budi.santoso');
    expect(d.diverifikasi_oleh_nama).toBe('pengurus01');
    expect(d.barang_aktif).toEqual([
      expect.objectContaining({
        kode: 'GD-2610-0002',
        pinjaman: 3_500_000,
        jatuh_tempo: '2026-11-01',
      }),
    ]);
    expect(lain.transaksiGadai.findMany.mock.calls[0][0].where).toEqual({
      anggota_id: 1,
      status: 'gadai_aktif',
    });
    expect(d).not.toHaveProperty('gadai');
    expect(d).not.toHaveProperty('pembayaran');
    expect(d).not.toHaveProperty('nik_hmac');
    expect(db.findUnique.mock.calls[0][0].select).not.toHaveProperty('nik_hmac');
    expect(db.findUnique.mock.calls[0][0].select).not.toHaveProperty('transaksi');
  });

  it('pemilik tetap mendapat semua gadai (panel profil P08), tanpa data pribadi', async () => {
    db.findUnique.mockResolvedValue({ id: 1, nama_sesuai_ktp: 'Budi', alamat: 'Jl. Contoh' });
    lain.transaksiGadai.groupBy.mockResolvedValue([]);
    lain.transaksiGadai.findMany.mockResolvedValue([gadai('GD-2603-0001', 'ditebus', 2_000_000)]);
    const res = await profil('pemilik');
    expect(res.status).toBe(200);
    expect(res.body.data.gadai).toEqual([expect.objectContaining({ kode: 'GD-2603-0001' })]);
    expect(res.body.data).not.toHaveProperty('alamat');
    expect(lain.transaksiGadai.findMany.mock.calls[0][0].where).toEqual({ anggota_id: 1 });
  });

  it('tidak ada → 404, anggota → 403', async () => {
    db.findUnique.mockResolvedValue(null);
    lain.transaksiGadai.groupBy.mockResolvedValue([]);
    lain.transaksiGadai.findMany.mockResolvedValue([]);
    expect((await profil()).status).toBe(404);
    expect((await profil('anggota')).status).toBe(403);
  });
});

describe('GET /anggota/:id/riwayat (per halaman, sama dengan Pemantauan)', () => {
  const riwayat = (q, peran = 'pengurus') =>
    request(app).get(`/api/v1/anggota/1/riwayat${q}`).set('Authorization', token(peran));

  it('pembayaran halaman 2: skip/take, terbaru dulu, kode gadai, meta', async () => {
    db.findUnique.mockResolvedValue({ id: 1 });
    lain.pembayaranBunga.findMany.mockResolvedValue([
      {
        kode_kuitansi: 'KW-1',
        tanggal_bayar: new Date('2026-11-01T03:00:00Z'),
        bulan_dari: 1,
        bulan_sampai: 2,
        nominal: 140_000n,
        metode: 'tunai',
        status: 'valid',
        transaksi: { kode: 'GD-2610-0002' },
      },
    ]);
    lain.pembayaranBunga.count.mockResolvedValue(21);
    const res = await riwayat('?jenis=pembayaran&page=2');
    expect(res.status).toBe(200);
    expect(lain.pembayaranBunga.findMany.mock.calls[0][0]).toMatchObject({
      where: { transaksi: { anggota_id: 1 } },
      orderBy: [{ tanggal_bayar: 'desc' }, { id: 'desc' }],
      skip: 20,
      take: 20,
    });
    expect(res.body.data[0]).toMatchObject({ kode_gadai: 'GD-2610-0002', nominal: 140_000 });
    expect(res.body.meta).toEqual({ page: 2, limit: 20, total: 21, total_halaman: 2 });
  });

  it('bawaan gadai halaman 1; pengajuan dari tabel pengajuan', async () => {
    db.findUnique.mockResolvedValue({ id: 1 });
    lain.transaksiGadai.findMany.mockResolvedValue([]);
    lain.transaksiGadai.count.mockResolvedValue(0);
    const res = await riwayat('');
    expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 0, total_halaman: 1 });
    expect(lain.transaksiGadai.findMany.mock.calls[0][0].where).toEqual({ anggota_id: 1 });
    lain.pengajuanGadai.findMany.mockResolvedValue([]);
    lain.pengajuanGadai.count.mockResolvedValue(0);
    expect((await riwayat('?jenis=pengajuan')).status).toBe(200);
    expect(lain.pengajuanGadai.findMany).toHaveBeenCalled();
  });

  it('anggota tidak ada → 404; jenis salah → 400; pemilik & anggota → 403', async () => {
    db.findUnique.mockResolvedValue(null);
    lain.transaksiGadai.findMany.mockResolvedValue([]);
    lain.transaksiGadai.count.mockResolvedValue(0);
    expect((await riwayat('')).status).toBe(404);
    expect((await riwayat('?jenis=lelang')).status).toBe(400);
    expect((await riwayat('', 'pemilik')).status).toBe(403);
    expect((await riwayat('', 'anggota')).status).toBe(403);
  });
});

describe('PATCH /anggota/:id/status (BR-14)', () => {
  const ubah = (body, peran = 'pengurus') =>
    request(app).patch('/api/v1/anggota/1/status').set('Authorization', token(peran)).send(body);
  const alasan = 'Permintaan anggota sendiri';

  it('aktif → nonaktif berhasil dan tercatat di jejak audit', async () => {
    db.findUnique.mockResolvedValue({ status_akun: 'aktif' });
    db.update.mockResolvedValue({ id: 1, status_akun: 'nonaktif' });
    const res = await ubah({ status_akun: 'nonaktif', alasan });
    expect(res.status).toBe(200);
    expect(db.update.mock.calls[0][0]).toMatchObject({
      where: { id: 1 },
      data: { status_akun: 'nonaktif' },
    });
    expect(audit.create.mock.calls[0][0].data).toMatchObject({
      entitas: 'Anggota',
      entitas_id: 1,
      aksi: 'ubah_status',
      nilai_lama: JSON.stringify({ status_akun: 'aktif' }),
      nilai_baru: JSON.stringify({ status_akun: 'nonaktif', alasan }),
      pelaku_id: 7,
    });
  });

  it('nonaktif → aktif berhasil', async () => {
    db.findUnique.mockResolvedValue({ status_akun: 'nonaktif' });
    db.update.mockResolvedValue({ id: 1, status_akun: 'aktif' });
    expect((await ubah({ status_akun: 'aktif', alasan })).status).toBe(200);
  });

  it('status sama atau masih menunggu → 409, tanpa perubahan', async () => {
    db.findUnique.mockResolvedValue({ status_akun: 'aktif' });
    expect((await ubah({ status_akun: 'aktif', alasan })).status).toBe(409);
    db.findUnique.mockResolvedValue({ status_akun: 'menunggu' });
    expect((await ubah({ status_akun: 'nonaktif', alasan })).status).toBe(409);
    expect(db.update).not.toHaveBeenCalled();
    expect(audit.create).not.toHaveBeenCalled();
  });

  it('tanpa alasan atau status tidak dikenal → 400', async () => {
    expect((await ubah({ status_akun: 'nonaktif' })).status).toBe(400);
    expect((await ubah({ status_akun: 'ditolak', alasan })).status).toBe(400);
  });

  it('anggota tidak ada → 404; pemilik → 403', async () => {
    db.findUnique.mockResolvedValue(null);
    expect((await ubah({ status_akun: 'nonaktif', alasan })).status).toBe(404);
    expect((await ubah({ status_akun: 'nonaktif', alasan }, 'pemilik')).status).toBe(403);
  });
});

describe('pemilik hanya baca anggota (PRD 2.1)', () => {
  it('daftar tanpa NIK/KTP/alamat/HP; detail, verifikasi → 403', async () => {
    db.findMany.mockResolvedValue([
      {
        id: 1,
        kode_anggota: 'AG-2611-0001',
        nama_sesuai_ktp: 'Budi (CONTOH)',
        nik_tersamar: '3201********0001',
        status_akun: 'aktif',
        _count: { transaksi: 2 },
      },
    ]);
    const res = await request(app)
      .get('/api/v1/anggota?status_akun=aktif')
      .set('Authorization', token('pemilik'));
    expect(res.status).toBe(200);
    expect(res.body.data[0]).toMatchObject({ kode_anggota: 'AG-2611-0001', gadai_aktif: 2 });
    expect(res.body.data[0]).not.toHaveProperty('nik_tersamar');
    const detail = await request(app)
      .get('/api/v1/anggota/1')
      .set('Authorization', token('pemilik'));
    expect(detail.status).toBe(403);
    expect((await verifikasi({ aksi: 'terima' }, 'pemilik')).status).toBe(403);
  });
});
