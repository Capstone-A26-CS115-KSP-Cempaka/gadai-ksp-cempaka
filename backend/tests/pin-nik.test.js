/**
 * Tes buka NIK lengkap dengan PIN di Profil anggota (Figma SA-61, SA-61a, SA-61b, SA-61c).
 * Penanggung jawab: Hafizh.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  pengguna: { findUnique: vi.fn() },
  anggota: { findUnique: vi.fn(), update: vi.fn() },
  jejakAudit: { create: vi.fn() },
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { encryptBuffer } = await import('../src/utils/crypto.js');

const app = createApp();
const NIK = '3201041288030007';
const PIN_HASH = await bcrypt.hash('480215', 4);
const token = (peran = 'anggota') =>
  `Bearer ${jwt.sign({ id: 3, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const kirim = (pin, peran) =>
  request(app).post('/api/v1/auth/saya/nik').set('Authorization', token(peran)).send({ pin });
const anggota = (lain = {}) => ({
  id: 31,
  pin_hash: PIN_HASH,
  nik_terenkripsi: encryptBuffer(Buffer.from(NIK)),
  pin_gagal: 0,
  pin_terkunci_sampai: null,
  ...lain,
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe('POST /api/v1/auth/saya/nik', () => {
  it('PIN benar membuka NIK lengkap, mereset hitungan, dan dicatat di jejak audit', async () => {
    db.anggota.findUnique.mockResolvedValue(anggota({ pin_gagal: 2 }));

    const res = await kirim('480215');

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ nik: NIK });
    expect(db.anggota.update.mock.calls[0][0].data).toEqual({
      pin_gagal: 0,
      pin_terkunci_sampai: null,
    });
    expect(db.jejakAudit.create.mock.calls[0][0].data).toMatchObject({
      entitas: 'Anggota',
      entitas_id: 31,
      aksi: 'lihat_nik',
      pelaku_id: 3,
    });
  });

  it('PIN salah: 400 dengan sisa percobaan, NIK tidak dikirim', async () => {
    db.anggota.findUnique.mockResolvedValue(anggota());

    const res = await kirim('111111');

    expect(res.status).toBe(400);
    expect(res.body.error.details[0]).toEqual({
      field: 'pin',
      message: 'PIN salah. Sisa 2 kali percobaan.',
    });
    expect(JSON.stringify(res.body)).not.toContain(NIK);
    expect(db.anggota.update.mock.calls[0][0].data).toEqual({
      pin_gagal: 1,
      pin_terkunci_sampai: null,
    });
  });

  it('salah ke-3 mengunci 15 menit (429 PIN_DIKUNCI + waktu buka)', async () => {
    db.anggota.findUnique.mockResolvedValue(anggota({ pin_gagal: 2 }));

    const res = await kirim('111111');

    expect(res.status).toBe(429);
    expect(res.body.error.code).toBe('PIN_DIKUNCI');
    const sampai = new Date(res.body.error.details[0].terkunci_sampai).getTime();
    expect(sampai - Date.now()).toBeGreaterThan(14 * 60 * 1000);
    expect(db.anggota.update.mock.calls[0][0].data.pin_gagal).toBe(0);
  });

  it('selama terkunci, PIN benar pun ditolak tanpa dicek', async () => {
    const sampai = new Date(Date.now() + 10 * 60 * 1000);
    db.anggota.findUnique.mockResolvedValue(anggota({ pin_terkunci_sampai: sampai }));

    const res = await kirim('480215');

    expect(res.status).toBe(429);
    expect(res.body.error.details[0].terkunci_sampai).toBe(sampai.toISOString());
    expect(db.anggota.update).not.toHaveBeenCalled();
  });

  it('kunci yang sudah lewat dihitung dari nol lagi', async () => {
    db.anggota.findUnique.mockResolvedValue(
      anggota({ pin_gagal: 0, pin_terkunci_sampai: new Date(Date.now() - 1000) }),
    );

    const res = await kirim('111111');

    expect(res.status).toBe(400);
    expect(db.anggota.update.mock.calls[0][0].data.pin_gagal).toBe(1);
  });

  it('anggota lama tanpa PIN: 409 PIN_BELUM_ADA', async () => {
    db.anggota.findUnique.mockResolvedValue(anggota({ pin_hash: null, nik_terenkripsi: null }));

    const res = await kirim('480215');

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('PIN_BELUM_ADA');
  });

  it('PIN bukan 6 digit ditolak validasi', async () => {
    const res = await kirim('12a4');
    expect(res.status).toBe(400);
    expect(db.anggota.findUnique).not.toHaveBeenCalled();
  });

  it('hanya untuk anggota', async () => {
    const res = await kirim('480215', 'pengurus');
    expect(res.status).toBe(403);
  });
});

describe('GET /api/v1/auth/saya', () => {
  it('mengirim ada_pin tanpa hash PIN maupun NIK terenkripsi', async () => {
    db.pengguna.findUnique.mockResolvedValue({
      id: 3,
      username: 'anggota01',
      peran: 'anggota',
      anggota: { status_akun: 'aktif', ...anggota() },
    });

    const res = await request(app).get('/api/v1/auth/saya').set('Authorization', token());

    expect(res.body.data.anggota.ada_pin).toBe(true);
    expect(res.body.data.anggota).not.toHaveProperty('pin_hash');
    expect(res.body.data.anggota).not.toHaveProperty('nik_terenkripsi');
  });
});
