/**
 * Tes modul autentikasi, penguncian akun (5x gagal), ubah kata sandi, dan middleware anggota aktif.
 * Penanggung jawab: Atfal.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  pengguna: {
    findUnique: vi.fn(),
    update: vi.fn(),
  },
  anggota: {
    findUnique: vi.fn(),
  },
  jejakAudit: {
    create: vi.fn(),
  },
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { requireActiveMember } = await import('../src/middlewares/auth.js');

const app = createApp();
const HASH_BENAR = await bcrypt.hash('Password123!', 4);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/v1/auth/login', () => {
  it('login berhasil mengembalikan token, peran, dan status_akun', async () => {
    db.pengguna.findUnique.mockResolvedValue({
      id: 1,
      username: 'pengurus01',
      password_hash: HASH_BENAR,
      peran: 'pengurus',
      gagal_login: 0,
      terkunci_sampai: null,
      anggota: null,
    });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'pengurus01', password: 'Password123!' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ peran: 'pengurus', status_akun: 'aktif' });
    expect(res.body.token).toBeTruthy();
    expect(db.jejakAudit.create.mock.calls[0][0].data).toMatchObject({
      entitas: 'Pengguna',
      entitas_id: 1,
      aksi: 'login',
      pelaku_id: 1,
    });
  });

  it('sandi salah pada percobaan ke-1 mengembalikan 401 dan menambah gagal_login', async () => {
    db.pengguna.findUnique.mockResolvedValue({
      id: 2,
      username: 'pengurus02',
      password_hash: HASH_BENAR,
      peran: 'pengurus',
      gagal_login: 0,
      terkunci_sampai: null,
      anggota: null,
    });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'pengurus02', password: 'salah' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('BELUM_MASUK');
    expect(db.jejakAudit.create).not.toHaveBeenCalled(); // login gagal tidak dicatat sebagai login
    expect(db.pengguna.update).toHaveBeenCalledWith({
      where: { id: 2 },
      data: { gagal_login: 1, terkunci_sampai: null },
    });
  });

  it('sandi salah ke-5 mengunci akun selama 15 menit (429 TERLALU_BANYAK)', async () => {
    db.pengguna.findUnique.mockResolvedValue({
      id: 2,
      username: 'pengurus02',
      password_hash: HASH_BENAR,
      peran: 'pengurus',
      gagal_login: 4,
      terkunci_sampai: null,
      anggota: null,
    });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'pengurus02', password: 'salah' });

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('TERLALU_BANYAK');
    expect(db.pengguna.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 2 },
        data: expect.objectContaining({
          gagal_login: 5,
          terkunci_sampai: expect.any(Date),
        }),
      }),
    );
  });

  it('login selama akun masih terkunci ditolak 429 meski sandi benar', async () => {
    db.pengguna.findUnique.mockResolvedValue({
      id: 2,
      username: 'pengurus02',
      password_hash: HASH_BENAR,
      peran: 'pengurus',
      gagal_login: 5,
      terkunci_sampai: new Date(Date.now() + 10 * 60 * 1000),
      anggota: null,
    });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'pengurus02', password: 'Password123!' });

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('TERLALU_BANYAK');
  });

  it('kunci yang sudah habis masa 15 menitnya dihitung ulang dari 0 saat salah lagi', async () => {
    db.pengguna.findUnique.mockResolvedValue({
      id: 2,
      username: 'pengurus02',
      password_hash: HASH_BENAR,
      peran: 'pengurus',
      gagal_login: 5,
      terkunci_sampai: new Date(Date.now() - 60 * 1000), // sudah lewat 1 menit
      anggota: null,
    });

    const res = await request(app)
      .post('/api/v1/auth/login')
      .send({ username: 'pengurus02', password: 'salah' });

    expect(res.status).toBe(401);
    expect(db.pengguna.update).toHaveBeenCalledWith({
      where: { id: 2 },
      data: { gagal_login: 1, terkunci_sampai: null },
    });
  });
});

describe('GET /api/v1/auth/saya', () => {
  it('anggota mendapat data profil dengan NIK tersamar saja', async () => {
    const token = `Bearer ${jwt.sign({ id: 3, peran: 'anggota', status_akun: 'aktif' }, env.jwtSecret)}`;
    db.pengguna.findUnique.mockResolvedValue({
      id: 3,
      username: 'anggota01',
      peran: 'anggota',
      anggota: {
        kode_anggota: 'AG-0118',
        nama_sesuai_ktp: 'Budi Santoso',
        status_akun: 'aktif',
        nik_tersamar: '3201********0118',
        alamat: 'Jl. Melati No. 8 (DATA CONTOH)',
        nomor_telepon: '081234567890',
      },
    });

    const res = await request(app).get('/api/v1/auth/saya').set('Authorization', token);

    expect(res.status).toBe(200);
    expect(res.body.data.anggota).toMatchObject({ nik_tersamar: '3201********0118' });
    const pilih = db.pengguna.findUnique.mock.calls[0][0].select.anggota.select;
    expect(pilih).toMatchObject({ nik_tersamar: true, alamat: true, nomor_telepon: true });
    expect(pilih).not.toHaveProperty('nik_hmac');
    expect(pilih).not.toHaveProperty('ktp_berkas_id');
  });
});

describe('PATCH /api/v1/auth/kata-sandi', () => {
  it('ubah sandi dengan kata sandi lama yang salah mengembalikan 400', async () => {
    const token = `Bearer ${jwt.sign({ id: 3, peran: 'anggota', status_akun: 'aktif' }, env.jwtSecret)}`;
    db.pengguna.findUnique.mockResolvedValue({
      id: 3,
      password_hash: HASH_BENAR,
    });

    const res = await request(app)
      .patch('/api/v1/auth/kata-sandi')
      .set('Authorization', token)
      .send({ kata_sandi_lama: 'SandiLamaSalah!', kata_sandi_baru: 'SandiBaru123!' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDASI_GAGAL');
  });
});

describe('Middleware requireActiveMember', () => {
  it('menolak anggota yang di DB statusnya masih menunggu meski token lama', async () => {
    db.anggota.findUnique.mockResolvedValue({ status_akun: 'menunggu' });
    const req = { user: { id: 4, peran: 'anggota', status_akun: 'aktif' } };
    const next = vi.fn();

    await requireActiveMember(req, {}, next);

    expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 403 }));
  });

  it('mengizinkan anggota yang sudah diverifikasi aktif di DB', async () => {
    db.anggota.findUnique.mockResolvedValue({ status_akun: 'aktif' });
    const req = { user: { id: 4, peran: 'anggota', status_akun: 'menunggu' } };
    const next = vi.fn();

    await requireActiveMember(req, {}, next);

    expect(next).toHaveBeenCalledWith();
    expect(req.user.status_akun).toBe('aktif');
  });
});
