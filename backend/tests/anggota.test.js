import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  findUnique: vi.fn(),
  findFirst: vi.fn(),
  findMany: vi.fn(),
  update: vi.fn(),
}));
const audit = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock('../src/lib/prisma.js', () => ({
  prisma: {
    anggota: db,
    jejakAudit: audit,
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

describe('GET /anggota/:id/profil', () => {
  const profil = (peran = 'pengurus') =>
    request(app).get('/api/v1/anggota/1/profil').set('Authorization', token(peran));
  const gadai = (kode, status, pinjaman, bayar = []) => ({
    kode,
    nama_barang_snap: 'Laptop Asus',
    pinjaman_disetujui: BigInt(pinjaman),
    tanggal_gadai: new Date('2026-10-01T03:00:00Z'),
    jatuh_tempo: new Date('2026-11-01T00:00:00Z'),
    tanggal_tebus: null,
    tanggal_lelang: null,
    status,
    pembayaran_bunga: bayar,
  });

  it('statistik, riwayat, dan akun; NIK hanya tersamar', async () => {
    db.findUnique.mockResolvedValue({
      id: 1,
      kode_anggota: 'AG-0001',
      nama_sesuai_ktp: 'Budi',
      nik_tersamar: '3201********0001',
      status_akun: 'aktif',
      pengguna: { username: 'budi.santoso' },
      verifikator: { username: 'pengurus01' },
      transaksi: [
        gadai('GD-2610-0002', 'gadai_aktif', 3_500_000, [
          {
            kode_kuitansi: 'KW-1',
            tanggal_bayar: new Date('2026-11-01T03:00:00Z'),
            bulan_dari: 1,
            bulan_sampai: 1,
            nominal: 70_000n,
            metode: 'tunai',
            status: 'valid',
          },
        ]),
        gadai('GD-2603-0001', 'ditebus', 2_000_000),
      ],
      pengajuan: [
        {
          kode: 'PG-2610-0001',
          nama_barang_snap: 'Laptop Asus',
          pinjaman_diminta: 3_500_000n,
          status: 'selesai',
          diajukan_pada: new Date('2026-09-30T03:00:00Z'),
        },
      ],
    });
    const res = await profil();
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.statistik).toEqual({
      gadai_aktif: 1,
      total_gadai: 2,
      ditebus: 1,
      pokok_aktif: 3_500_000,
    });
    expect(d.username).toBe('budi.santoso');
    expect(d.diverifikasi_oleh_nama).toBe('pengurus01');
    expect(d.gadai[0]).toMatchObject({
      kode: 'GD-2610-0002',
      pinjaman: 3_500_000,
      jatuh_tempo: '2026-11-01',
    });
    expect(d.pembayaran).toEqual([
      expect.objectContaining({
        kode_kuitansi: 'KW-1',
        kode_gadai: 'GD-2610-0002',
        nominal: 70_000,
      }),
    ]);
    expect(d.pengajuan[0]).toMatchObject({ kode: 'PG-2610-0001', pinjaman_diminta: 3_500_000 });
    expect(d).not.toHaveProperty('nik_hmac');
    expect(db.findUnique.mock.calls[0][0].select).not.toHaveProperty('nik_hmac');
  });

  it('tidak ada → 404, anggota → 403', async () => {
    db.findUnique.mockResolvedValue(null);
    expect((await profil()).status).toBe(404);
    expect((await profil('anggota')).status).toBe(403);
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
