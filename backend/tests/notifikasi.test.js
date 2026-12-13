/**
 * Tes notifikasi dalam aplikasi (FR-38). Penanggung jawab: Hafizh. Prisma diganti tiruan.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  notifikasi: {
    create: vi.fn(),
    createMany: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    updateMany: vi.fn(),
  },
  anggota: { findUnique: vi.fn(), findFirst: vi.fn(), update: vi.fn() },
  pengajuanGadai: { findUnique: vi.fn(), updateMany: vi.fn() },
  transaksiGadai: { findUnique: vi.fn(), findMany: vi.fn() },
  pembayaranBunga: { findUnique: vi.fn() },
  parameterGadai: { findMany: vi.fn() },
  jejakAudit: { create: vi.fn() },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));
// Kedaluwarsa otomatis dites terpisah di pengajuan-kedaluwarsa.test.js.
vi.mock('../src/modules/pengajuan/pengajuan.kedaluwarsa.js', () => ({
  tandaiKedaluwarsa: vi.fn(async () => {}),
}));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { kirimNotifikasi } = await import('../src/modules/notifikasi/notifikasi.service.js');
const { tandaiKedaluwarsa } = await import('../src/modules/pengajuan/pengajuan.kedaluwarsa.js');

const app = createApp();
const token = (peran, id = 3) =>
  `Bearer ${jwt.sign({ id, peran, status_akun: 'aktif' }, env.jwtSecret, { noTimestamp: true })}`;
const panggil = (metode, url, t = token('anggota'), body) =>
  request(app)[metode](`/api/v1${url}`).set('Authorization', t).send(body);
const dibuat = () => db.notifikasi.create.mock.calls.map(([a]) => a.data);
const anggota = { pengguna_id: 3 };
const pengajuan = (ubah = {}) => ({
  kode: 'PG-2611-0020',
  nama_barang_snap: 'Laptop Asus',
  alasan_tolak: null,
  batas_kedatangan: new Date('2026-11-09T16:59:59Z'),
  anggota,
  ...ubah,
});
const gadai = {
  kode: 'GD-2611-0042',
  nama_barang_snap: 'Laptop Asus',
  pinjaman_disetujui: 9_500_000n,
  bunga_per_bulan: 190_000n,
  jatuh_tempo: new Date('2026-12-03T00:00:00Z'),
  anggota,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-11-25T03:00:00Z') });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  db.$transaction.mockImplementation((fn) => fn(db));
  db.notifikasi.findMany.mockResolvedValue([]);
  db.notifikasi.count.mockResolvedValue(0);
  db.transaksiGadai.findMany.mockResolvedValue([]);
  db.parameterGadai.findMany.mockResolvedValue([
    { kunci: 'ambang_jatuh_tempo_hari', nilai: '7' },
    { kunci: 'batas_kedatangan_hari', nilai: '7' },
  ]);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('kirimNotifikasi', () => {
  it('pengajuan diterima: pesan memuat batas datang dan kode, tertaut ke pengajuannya', async () => {
    db.pengajuanGadai.findUnique.mockResolvedValue(pengajuan());
    await kirimNotifikasi('pengajuan_diterima', 'PG-2611-0020');
    expect(dibuat()).toEqual([
      {
        pengguna_id: 3,
        jenis: 'pengajuan_diterima',
        judul: 'Pengajuan diterima',
        pesan: expect.stringMatching(/9 Nov 2026.*PG-2611-0020/),
        tautan: '/anggota/pengajuan/PG-2611-0020',
      },
    ]);
  });

  it('ditolak: alasan ikut; pesan panjang dipotong 300 karakter', async () => {
    db.pengajuanGadai.findUnique.mockResolvedValue(
      pengajuan({ alasan_tolak: 'x'.repeat(200), nama_barang_snap: 'y'.repeat(150) }),
    );
    await kirimNotifikasi('pengajuan_ditolak', 'PG-2611-0020');
    expect(dibuat()[0].pesan).toContain('Alasan: x');
    expect(dibuat()[0].pesan).toHaveLength(300);
  });

  it('transaksi aktif, pembayaran, ditebus, pendaftaran', async () => {
    db.transaksiGadai.findUnique.mockResolvedValue(gadai);
    await kirimNotifikasi('gadai_aktif', gadai.kode);
    db.pembayaranBunga.findUnique.mockResolvedValue({
      kode_kuitansi: 'KW-261125-001',
      bulan_dari: 2,
      bulan_sampai: 3,
      nominal: 380_000n,
      transaksi: gadai,
    });
    await kirimNotifikasi('pembayaran_tercatat', 'KW-261125-001');
    await kirimNotifikasi('gadai_ditebus', gadai.kode);
    db.anggota.findUnique.mockResolvedValue({ ...anggota, kode_anggota: 'AG-2611-0001' });
    await kirimNotifikasi('pendaftaran_diterima', 10);
    const [aktif, bayar, ditebus, daftar] = dibuat();
    expect(aktif.pesan).toContain('pinjaman Rp 9.500.000, bunga Rp 190.000/bulan');
    expect(bayar.pesan).toContain('Bunga bulan 2–3 GD-2611-0042 sebesar Rp 380.000');
    expect(ditebus).toMatchObject({ pengguna_id: 3, tautan: '/anggota/gadai/GD-2611-0042' });
    expect(daftar.pesan).toContain('AG-2611-0001');
  });

  it('anggota tanpa akun dilewati; galat tidak dilempar', async () => {
    db.transaksiGadai.findUnique.mockResolvedValue({ ...gadai, anggota: { pengguna_id: null } });
    await kirimNotifikasi('gadai_aktif', gadai.kode);
    expect(db.notifikasi.create).not.toHaveBeenCalled();
    db.transaksiGadai.findUnique.mockRejectedValue(new Error('mati'));
    await expect(kirimNotifikasi('gadai_aktif', gadai.kode)).resolves.toBeUndefined();
  });
});

describe('aksi pengurus memunculkan tepat satu notifikasi', () => {
  it('review terima', async () => {
    db.pengajuanGadai.updateMany.mockResolvedValue({ count: 1 });
    db.pengajuanGadai.findUnique.mockResolvedValue(
      pengajuan({
        status: 'diterima',
        jenis_barang: { nama: 'Laptop', satuan: 'unit' },
        merek: { nama: 'Asus' },
      }),
    );
    const res = await panggil('patch', '/pengajuan/PG-2611-0020/review', token('pengurus', 1), {
      aksi: 'terima',
    });
    expect(res.status).toBe(200);
    expect(dibuat().map((d) => d.jenis)).toEqual(['pengajuan_diterima']);
  });

  it('review bentrok (409) → tidak ada notifikasi', async () => {
    db.pengajuanGadai.updateMany.mockResolvedValue({ count: 0 });
    db.pengajuanGadai.findUnique.mockResolvedValue({ status: 'dibatalkan' });
    const res = await panggil('patch', '/pengajuan/PG-2611-0020/review', token('pengurus', 1), {
      aksi: 'terima',
    });
    expect(res.status).toBe(409);
    expect(dibuat()).toEqual([]);
  });

  it('pengajuan ditolak saat peninjauan', async () => {
    db.pengajuanGadai.findUnique.mockResolvedValue(pengajuan({ status: 'diterima' }));
    db.pengajuanGadai.updateMany.mockResolvedValue({ count: 1 });
    await panggil('post', '/pengajuan/PG-2611-0020/peninjauan', token('pengurus', 1), {
      aksi: 'tolak',
      alasan: 'Barang tidak sesuai.',
    });
    expect(dibuat().map((d) => d.jenis)).toEqual(['pengajuan_ditolak']);
  });

  it.each([
    ['terima', undefined, 'pendaftaran_diterima'],
    ['tolak', 'Foto KTP buram', 'pendaftaran_ditolak'],
  ])('verifikasi pendaftaran %s', async (aksi, alasan, jenis) => {
    db.anggota.findUnique.mockResolvedValue({ ...anggota, status_akun: 'menunggu' });
    db.anggota.findFirst.mockResolvedValue(null);
    db.anggota.update.mockResolvedValue({ id: 10 });
    const res = await panggil('patch', '/anggota/10/verifikasi', token('pengurus', 1), {
      aksi,
      alasan,
    });
    expect(res.status).toBe(200);
    expect(dibuat().map((d) => d.jenis)).toEqual([jenis]);
  });
});

describe('GET /notifikasi', () => {
  it('hanya milik akun yang masuk, dengan jumlah belum dibaca', async () => {
    db.notifikasi.count.mockResolvedValue(2);
    const res = await panggil('get', '/notifikasi?pengguna_id=99');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: [],
      belum_dibaca: 2,
      meta: { page: 1, limit: 20, total: 2, total_halaman: 1 },
    });
    expect(db.notifikasi.findMany.mock.calls[0][0].where).toEqual({ pengguna_id: 3 });
    expect((await request(app).get('/api/v1/notifikasi')).status).toBe(401);
  });

  it('per halaman (20, sama dengan Pemantauan) dan per tab jenis', async () => {
    db.notifikasi.count.mockResolvedValue(45);
    const res = await panggil('get', '/notifikasi?tab=pengajuan&page=3');
    expect(res.body.meta).toEqual({ page: 3, limit: 20, total: 45, total_halaman: 3 });
    const arg = db.notifikasi.findMany.mock.calls[0][0];
    expect(arg).toMatchObject({ skip: 40, take: 20 });
    expect(arg.where).toEqual({
      pengguna_id: 3,
      jenis: { in: ['pengajuan_diterima', 'pengajuan_ditolak', 'pengajuan_kedaluwarsa'] },
    });
    // Belum dibaca tetap dihitung untuk semua jenis.
    expect(db.notifikasi.count).toHaveBeenCalledWith({ where: { pengguna_id: 3, dibaca: false } });

    db.notifikasi.findMany.mockClear();
    await panggil('get', '/notifikasi?tab=gadai');
    expect(db.notifikasi.findMany.mock.calls[0][0].where.jenis.notIn).toEqual([
      'pengajuan_diterima',
      'pengajuan_ditolak',
      'pengajuan_kedaluwarsa',
      'pendaftaran_diterima',
      'pendaftaran_ditolak',
    ]);
    expect((await panggil('get', '/notifikasi?tab=lain')).status).toBe(400);
    expect((await panggil('get', '/notifikasi?limit=101')).status).toBe(400);
  });

  it('/jumlah: hanya hitungan belum dibaca, pengingat & kedaluwarsa tetap disiapkan', async () => {
    db.notifikasi.count.mockResolvedValue(4);
    const res = await panggil('get', '/notifikasi/jumlah');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ belum_dibaca: 4 });
    expect(db.notifikasi.findMany).not.toHaveBeenCalled();
    expect(tandaiKedaluwarsa).toHaveBeenCalledWith({ anggota: { pengguna_id: 3 } });
  });

  it('jatuh tempo dekat → pengingat dibuat sekali, ambang dari parameter', async () => {
    db.transaksiGadai.findMany.mockResolvedValue([gadai]);
    await panggil('get', '/notifikasi');
    expect(db.transaksiGadai.findMany.mock.calls[0][0].where).toEqual({
      anggota: { pengguna_id: 3 },
      status: 'gadai_aktif',
      jatuh_tempo: {
        gte: new Date('2026-11-25T00:00:00Z'),
        lte: new Date('2026-12-02T00:00:00Z'),
      },
    });
    const [baru] = db.notifikasi.createMany.mock.calls[0][0].data;
    expect(baru).toMatchObject({ jenis: 'jatuh_tempo', judul: 'Jatuh tempo dalam 7 hari' });
    // Baris akun hanya dikunci, tidak ditulis.
    expect(db.$queryRaw.mock.calls[0][0].join('?')).toMatch(
      /^SELECT id FROM Pengguna WITH \(UPDLOCK/,
    );

    db.notifikasi.createMany.mockClear();
    db.notifikasi.findMany.mockResolvedValue([{ pesan: baru.pesan }]);
    await panggil('get', '/notifikasi');
    expect(db.notifikasi.createMany).not.toHaveBeenCalled();
  });

  it('anggota: pengajuan lewat batas ditandai kedaluwarsa dulu; gagal pun daftar tetap tampil', async () => {
    await panggil('get', '/notifikasi');
    expect(tandaiKedaluwarsa).toHaveBeenCalledWith({ anggota: { pengguna_id: 3 } });
    // Ditandai sebelum daftar dibaca, supaya notifikasinya ikut terbaca.
    expect(tandaiKedaluwarsa.mock.invocationCallOrder[0]).toBeLessThan(
      db.notifikasi.findMany.mock.invocationCallOrder[0],
    );
    tandaiKedaluwarsa.mockRejectedValueOnce(new Error('mati'));
    expect((await panggil('get', '/notifikasi')).status).toBe(200);
    tandaiKedaluwarsa.mockClear();
    await panggil('get', '/notifikasi', token('pengurus', 1));
    expect(tandaiKedaluwarsa).not.toHaveBeenCalled();
  });

  it('pengingat gagal → daftar tetap tampil; pengurus tidak dibuatkan pengingat', async () => {
    db.parameterGadai.findMany.mockRejectedValue(new Error('mati'));
    expect((await panggil('get', '/notifikasi')).status).toBe(200);
    db.parameterGadai.findMany.mockClear();
    expect((await panggil('get', '/notifikasi', token('pengurus', 1))).status).toBe(200);
    expect(db.parameterGadai.findMany).not.toHaveBeenCalled();
  });
});

describe('PATCH dibaca', () => {
  it('milik sendiri 200, milik orang lain 404, id salah 400', async () => {
    db.notifikasi.updateMany.mockResolvedValueOnce({ count: 1 });
    expect((await panggil('patch', '/notifikasi/5/dibaca')).status).toBe(200);
    expect(db.notifikasi.updateMany.mock.calls[0][0].where).toEqual({ id: 5, pengguna_id: 3 });
    db.notifikasi.updateMany.mockResolvedValueOnce({ count: 0 });
    expect((await panggil('patch', '/notifikasi/6/dibaca')).status).toBe(404);
    expect((await panggil('patch', '/notifikasi/abc/dibaca')).status).toBe(400);
  });

  it('tandai semua hanya milik sendiri', async () => {
    db.notifikasi.updateMany.mockResolvedValueOnce({ count: 4 });
    const res = await panggil('patch', '/notifikasi/dibaca');
    expect(res.body).toEqual({ ditandai: 4 });
    expect(db.notifikasi.updateMany.mock.calls[0][0].where).toEqual({
      pengguna_id: 3,
      dibaca: false,
    });
  });
});
