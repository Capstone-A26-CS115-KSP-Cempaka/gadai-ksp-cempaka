/** Tes Pesan Anggota: sesi obrolan anggota ↔ pengurus (FR-29). Prisma tiruan. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => {
  const d = {
    anggota: { findUnique: vi.fn() },
    eskalasi: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      updateMany: vi.fn(),
      count: vi.fn(),
    },
    pesanEskalasi: { create: vi.fn() },
  };
  d.$transaction = vi.fn((fn) => fn(d));
  return d;
});
const notif = vi.hoisted(() => ({ kirimNotifikasi: vi.fn() }));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));
vi.mock('../src/modules/notifikasi/notifikasi.service.js', async (asli) => ({
  ...(await asli()),
  kirimNotifikasi: notif.kirimNotifikasi,
}));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { akhirSesi, bukaSesi, dalamJamKerja, ringkas } =
  await import('../src/modules/eskalasi/eskalasi.service.js');
const { samarkanNomorIdentitas } = await import('../src/utils/samarkan.js');

const app = createApp();
const token = (peran) =>
  `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const minta = (metode, path, peran = 'pengurus', body) =>
  request(app)[metode](`/api/v1${path}`).set('Authorization', token(peran)).send(body);

// 3 Des 2026 10.00 WIB (jam kerja)
const SIANG = new Date('2026-12-03T03:00:00Z');
const ANGGOTA = { id: 42, pengguna_id: 7 };

const sesi = (ubah = {}) => ({
  id: 5,
  ringkasan: 'Kenapa bunga saya berbeda, NIK 3519123456789012',
  status: 'menunggu',
  dibuka_pada: SIANG,
  berakhir_pada: new Date('2026-12-03T05:00:00Z'),
  ditangani_pada: null,
  penangan: null,
  anggota: { kode_anggota: 'AG-0001', nama_sesuai_ktp: 'Budi Contoh' },
  percakapan: null,
  pesan: [
    {
      id: 1,
      dari: 'anggota',
      isi: 'Kenapa bunga saya berbeda?',
      dibuat_pada: SIANG,
      pengirim: { username: 'budi' },
    },
  ],
  ...ubah,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(SIANG);
  db.anggota.findUnique.mockResolvedValue({ ...ANGGOTA, status_akun: 'aktif' });
  db.eskalasi.updateMany.mockResolvedValue({ count: 0 });
  db.eskalasi.findFirst.mockResolvedValue(sesi());
  db.eskalasi.findMany.mockResolvedValue([sesi()]);
  db.eskalasi.create.mockResolvedValue({ id: 5 });
  db.eskalasi.count.mockResolvedValue(0);
});
afterEach(() => vi.useRealTimers());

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

describe('ringkas', () => {
  it('paling panjang 300 karakter', () => {
    const r = ringkas('a'.repeat(400));
    expect(r).toHaveLength(300);
    expect(r.endsWith('…')).toBe(true);
  });
});

describe('jam kerja & lama sesi', () => {
  it.each([
    ['2026-12-03T00:00:00Z', true], // 07.00 WIB
    ['2026-12-02T23:59:00Z', false], // 06.59 WIB
    ['2026-12-03T11:59:00Z', true], // 18.59 WIB
    ['2026-12-03T12:00:00Z', false], // 19.00 WIB
  ])('%s → %s', (iso, hasil) => expect(dalamJamKerja(new Date(iso))).toBe(hasil));

  it('2 jam sejak dibuka', () => {
    expect(akhirSesi(SIANG).toISOString()).toBe('2026-12-03T05:00:00.000Z');
  });

  it('dibuka 18.00 WIB → berakhir di jam tutup 19.00 WIB, bukan 20.00', () => {
    expect(akhirSesi(new Date('2026-12-03T11:00:00Z')).toISOString()).toBe(
      '2026-12-03T12:00:00.000Z',
    );
  });
});

describe('bukaSesi', () => {
  it('di luar jam kerja → 409, tidak ada yang disimpan', async () => {
    vi.setSystemTime(new Date('2026-12-03T13:00:00Z')); // 20.00 WIB
    await expect(bukaSesi(ANGGOTA, { isi: 'Halo' })).rejects.toMatchObject({ status: 409 });
    expect(db.eskalasi.create).not.toHaveBeenCalled();
  });

  it('membuka sesi menunggu + pesan pertama, NIK disamarkan', async () => {
    db.eskalasi.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce(sesi());
    const hasil = await bukaSesi(ANGGOTA, { percakapanId: 900, isi: 'NIK 3519123456789012' });

    expect(db.eskalasi.create.mock.calls[0][0].data).toMatchObject({
      anggota_id: 42,
      percakapan_id: 900,
      ringkasan: 'NIK [nomor disamarkan]',
      status: 'menunggu',
      berakhir_pada: new Date('2026-12-03T05:00:00Z'),
    });
    expect(db.pesanEskalasi.create.mock.calls[0][0].data).toEqual({
      eskalasi_id: 5,
      pengirim_id: 7,
      dari: 'anggota',
      isi: 'NIK [nomor disamarkan]',
    });
    expect(hasil.ringkasan).not.toContain('3519123456789012');
    expect(hasil.pesan).toHaveLength(1);
  });

  it('sesi masih terbuka → pesan ditambahkan ke sesi itu, tidak membuka sesi baru', async () => {
    db.eskalasi.findFirst.mockResolvedValueOnce({ id: 5 });
    await bukaSesi(ANGGOTA, { isi: 'Satu lagi' });
    expect(db.eskalasi.create).not.toHaveBeenCalled();
    expect(db.pesanEskalasi.create.mock.calls[0][0].data.eskalasi_id).toBe(5);
  });

  it('dua klik bersamaan (index unik) → 409', async () => {
    db.eskalasi.findFirst.mockResolvedValue(null);
    db.eskalasi.create.mockRejectedValue(Object.assign(new Error('unik'), { code: 'P2002' }));
    await expect(bukaSesi(ANGGOTA, { isi: 'Halo' })).rejects.toMatchObject({ status: 409 });
  });

  it('sesi lewat berakhir_pada ditutup dulu sebelum dicari', async () => {
    db.eskalasi.findFirst.mockResolvedValueOnce({ id: 5 });
    await bukaSesi(ANGGOTA, { isi: 'Halo' });
    expect(db.eskalasi.updateMany.mock.calls[0][0]).toEqual({
      where: {
        anggota_id: 42,
        status: { in: ['menunggu', 'aktif'] },
        berakhir_pada: { lte: SIANG },
      },
      data: { status: 'kedaluwarsa' },
    });
  });
});

describe('GET /eskalasi', () => {
  it('bawaan terbuka: menunggu dulu, pesan terakhir ikut, NIK disamarkan', async () => {
    const res = await minta('get', '/eskalasi');
    expect(res.status).toBe(200);
    expect(db.eskalasi.findMany.mock.calls[0][0]).toMatchObject({
      where: { status: { in: ['menunggu', 'aktif'] } },
      orderBy: [{ status: 'desc' }, { id: 'asc' }],
    });
    expect(res.body.data[0]).toMatchObject({
      id: 5,
      status: 'menunggu',
      ringkasan: 'Kenapa bunga saya berbeda, NIK [nomor disamarkan]',
      anggota: { kode_anggota: 'AG-0001', nama: 'Budi Contoh' },
      asisten: null,
      pesan_terakhir: { dari: 'anggota', isi: 'Kenapa bunga saya berbeda?', pengirim: null },
    });
  });

  it('selesai = selesai + kedaluwarsa, terbaru dulu', async () => {
    await minta('get', '/eskalasi?status=selesai');
    expect(db.eskalasi.findMany.mock.calls[0][0]).toMatchObject({
      where: { status: { in: ['selesai', 'kedaluwarsa'] } },
      orderBy: { id: 'desc' },
    });
  });

  it('selesai per halaman (20, sama dengan Pemantauan): skip/take + meta', async () => {
    db.eskalasi.count.mockResolvedValue(41);
    const res = await minta('get', '/eskalasi?status=selesai&page=3');
    expect(res.status).toBe(200);
    expect(db.eskalasi.findMany.mock.calls[0][0]).toMatchObject({ skip: 40, take: 20 });
    expect(db.eskalasi.count).toHaveBeenCalledWith({
      where: { status: { in: ['selesai', 'kedaluwarsa'] } },
    });
    expect(res.body.meta).toEqual({ page: 3, limit: 20, total: 41, total_halaman: 3 });
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('tanpa page tetap paling banyak 100 tanpa meta', async () => {
    const res = await minta('get', '/eskalasi');
    expect(db.eskalasi.findMany.mock.calls[0][0].take).toBe(100);
    expect(res.body.meta).toBeUndefined();
  });

  it('status tidak dikenal → 400; anggota & pemilik → 403; tanpa token → 401', async () => {
    expect((await minta('get', '/eskalasi?status=baru')).status).toBe(400);
    expect((await minta('get', '/eskalasi', 'anggota')).status).toBe(403);
    expect((await minta('get', '/eskalasi', 'pemilik')).status).toBe(403);
    expect((await request(app).get('/api/v1/eskalasi')).status).toBe(401);
  });
});

describe('GET /eskalasi/:id', () => {
  it('sesi + semua pesan; tidak ada → 404', async () => {
    const res = await minta('get', '/eskalasi/5');
    expect(res.status).toBe(200);
    expect(res.body.data.pesan).toHaveLength(1);

    db.eskalasi.findFirst.mockResolvedValue(null);
    expect((await minta('get', '/eskalasi/99')).status).toBe(404);
  });
});

describe('POST /eskalasi/:id/pesan', () => {
  it('balasan pertama → aktif, pesan tersimpan, anggota diberi tahu', async () => {
    db.eskalasi.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    const res = await minta('post', '/eskalasi/5/pesan', 'pengurus', { isi: '  Bunga 2% ya  ' });

    expect(res.status).toBe(200);
    expect(db.eskalasi.updateMany.mock.calls[1][0]).toMatchObject({
      where: { id: 5, status: 'menunggu' },
      data: { status: 'aktif', ditangani_oleh: 7 },
    });
    expect(db.pesanEskalasi.create.mock.calls[0][0].data).toEqual({
      eskalasi_id: 5,
      pengirim_id: 7,
      dari: 'pengurus',
      isi: 'Bunga 2% ya',
    });
    expect(notif.kirimNotifikasi).toHaveBeenCalledWith('pesan_pengurus', 5);
  });

  it('sesi sudah aktif → pesan tersimpan tanpa notifikasi ulang', async () => {
    db.eskalasi.count.mockResolvedValueOnce(1);
    const res = await minta('post', '/eskalasi/5/pesan', 'pengurus', { isi: 'Ada lagi?' });
    expect(res.status).toBe(200);
    expect(db.pesanEskalasi.create).toHaveBeenCalled();
    expect(notif.kirimNotifikasi).not.toHaveBeenCalled();
  });

  it('sesi sudah tertutup → 409; tidak ada → 404; pesan kosong → 400', async () => {
    db.eskalasi.count.mockResolvedValueOnce(0).mockResolvedValueOnce(1);
    expect((await minta('post', '/eskalasi/5/pesan', 'pengurus', { isi: 'x' })).status).toBe(409);

    db.eskalasi.count.mockResolvedValue(0);
    expect((await minta('post', '/eskalasi/9/pesan', 'pengurus', { isi: 'x' })).status).toBe(404);

    expect((await minta('post', '/eskalasi/5/pesan', 'pengurus', { isi: '  ' })).status).toBe(400);
    expect(db.pesanEskalasi.create).not.toHaveBeenCalled();
  });
});

describe('PATCH /eskalasi/:id', () => {
  it('tandai selesai → status, penangan, waktunya', async () => {
    db.eskalasi.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    const res = await minta('patch', '/eskalasi/5', 'pengurus', { status: 'selesai' });
    expect(res.status).toBe(200);
    expect(db.eskalasi.updateMany.mock.calls[1][0]).toEqual({
      where: { id: 5, status: { in: ['menunggu', 'aktif'] } },
      data: { status: 'selesai', ditangani_oleh: 7, ditangani_pada: SIANG },
    });
  });

  it('sudah tertutup → 409; tidak ada → 404; body salah → 400; anggota → 403', async () => {
    expect((await minta('patch', '/eskalasi/5', 'pengurus', { status: 'selesai' })).status).toBe(
      409,
    );
    db.eskalasi.findFirst.mockResolvedValue(null);
    expect((await minta('patch', '/eskalasi/9', 'pengurus', { status: 'selesai' })).status).toBe(
      404,
    );
    expect((await minta('patch', '/eskalasi/5', 'pengurus', { status: 'baru' })).status).toBe(400);
    expect((await minta('patch', '/eskalasi/5', 'anggota', { status: 'selesai' })).status).toBe(
      403,
    );
  });
});

describe('sisi anggota: /asisten/pesan-pengurus', () => {
  it('GET → sesi terakhir + status jam kerja', async () => {
    const res = await minta('get', '/asisten/pesan-pengurus', 'anggota');
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      sesi: { id: 5, status: 'menunggu' },
      jam_kerja: true,
      jam_layanan: '07.00–19.00 WIB',
    });
  });

  it('POST tanpa sesi terbuka → 409; dengan sesi → pesan tersimpan', async () => {
    db.eskalasi.findFirst.mockResolvedValueOnce(null);
    expect(
      (await minta('post', '/asisten/pesan-pengurus', 'anggota', { isi: 'Halo' })).status,
    ).toBe(409);

    db.eskalasi.findFirst.mockResolvedValueOnce({ id: 5 });
    const res = await minta('post', '/asisten/pesan-pengurus', 'anggota', { isi: 'Halo' });
    expect(res.status).toBe(200);
    expect(db.pesanEskalasi.create.mock.calls[0][0].data).toMatchObject({
      eskalasi_id: 5,
      dari: 'anggota',
    });
  });

  it('pengurus tidak bisa memakai endpoint anggota → 403', async () => {
    expect((await minta('get', '/asisten/pesan-pengurus', 'pengurus')).status).toBe(403);
  });
});
