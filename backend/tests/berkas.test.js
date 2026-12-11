/**
 * Tes perlindungan data KTP: penyamaran & HMAC NIK, enkripsi AES-256-GCM, serta kontrol akses GET /berkas/:id.
 * Penanggung jawab: Atfal.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  berkas: {
    findUnique: vi.fn(),
  },
  jejakAudit: { create: vi.fn() },
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { encryptBuffer, decryptBuffer, hashNik } = await import('../src/utils/crypto.js');
const { samarkanNik } = await import('../src/modules/pendaftaran/pendaftaran.service.js');

const app = createApp();
const buatToken = (peran) =>
  `Bearer ${jwt.sign({ id: 1, peran, status_akun: 'aktif' }, env.jwtSecret)}`;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Perlindungan NIK & Enkripsi KTP', () => {
  it('menyamarkan NIK menjadi 4 digit awal + 8 bintang + 4 digit akhir', () => {
    expect(samarkanNik('3578123456780001')).toBe('3578********0001');
  });

  it('menghasilkan HMAC-SHA256 deterministik tanpa menyimpan NIK asli', () => {
    const h1 = hashNik('3578123456780001');
    const h2 = hashNik('3578123456780001');
    expect(h1).toBe(h2);
    expect(h1).toHaveLength(64);
    expect(h1).not.toContain('3578');
  });

  it('mengenkripsi dan mendekripsi foto KTP dengan AES-256-GCM', () => {
    const gambarAsli = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
    const terenkripsi = encryptBuffer(gambarAsli);

    expect(terenkripsi.equals(gambarAsli)).toBe(false);
    expect(decryptBuffer(terenkripsi).equals(gambarAsli)).toBe(true);
  });
});

describe('GET /api/v1/berkas/:id', () => {
  const gambarKtp = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  it('tanpa token ditolak 401', async () => {
    const res = await request(app).get('/api/v1/berkas/1');
    expect(res.status).toBe(401);
  });

  it('peran anggota ditolak 403', async () => {
    const res = await request(app)
      .get('/api/v1/berkas/1')
      .set('Authorization', buatToken('anggota'));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('AKSES_DITOLAK');
  });

  it('peran pemilik ditolak 403 (tidak boleh melihat NIK/KTP sama sekali)', async () => {
    const res = await request(app)
      .get('/api/v1/berkas/1')
      .set('Authorization', buatToken('pemilik'));
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('AKSES_DITOLAK');
  });

  it('peran pengurus berhasil mendapat gambar KTP yang sudah didekripsi', async () => {
    db.berkas.findUnique.mockResolvedValue({
      id: 1,
      entitas: 'ktp',
      mime: 'image/png',
      ukuran: gambarKtp.length,
      isi: encryptBuffer(gambarKtp),
    });

    const res = await request(app)
      .get('/api/v1/berkas/1')
      .set('Authorization', buatToken('pengurus'));

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('image/png');
    expect(res.headers['cache-control']).toContain('no-store');
    expect(Buffer.from(res.body).equals(gambarKtp)).toBe(true);
    // Prisma menolak id berupa teks di DB sungguhan; id harus angka hasil validasi Joi.
    expect(db.berkas.findUnique.mock.calls[0][0].where).toEqual({ id: 1 });
    // FR-43: akses KTP oleh pengurus tercatat di jejak audit.
    expect(db.jejakAudit.create.mock.calls[0][0].data).toMatchObject({
      entitas: 'Berkas',
      entitas_id: 1,
      aksi: 'akses_berkas',
      nilai_baru: JSON.stringify({ jenis: 'ktp' }),
      pelaku_id: 1,
    });
  });

  it('mengembalikan 404 jika berkas tidak ditemukan', async () => {
    db.berkas.findUnique.mockResolvedValue(null);

    const res = await request(app)
      .get('/api/v1/berkas/999')
      .set('Authorization', buatToken('pengurus'));

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('TIDAK_DITEMUKAN');
  });

  it('mengembalikan 400 jika ID berkas bukan bilangan bulat positif', async () => {
    const res = await request(app)
      .get('/api/v1/berkas/abc')
      .set('Authorization', buatToken('pengurus'));

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDASI_GAGAL');
  });
});
