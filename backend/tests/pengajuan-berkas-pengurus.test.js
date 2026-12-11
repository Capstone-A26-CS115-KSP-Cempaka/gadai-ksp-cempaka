/** Tes foto & dokumen pengajuan untuk review pengurus (FR-35, BR-15). Prisma diganti tiruan. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  pengajuanGadai: { findUnique: vi.fn(), count: vi.fn() },
  transaksiGadai: { count: vi.fn() },
  berkas: { findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn() },
  parameterGadai: { findMany: vi.fn() },
  jejakAudit: { create: vi.fn() },
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));
vi.mock('../src/modules/pengajuan/pengajuan.kedaluwarsa.js', () => ({
  tandaiKedaluwarsa: vi.fn(),
}));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { encryptBuffer } = await import('../src/utils/crypto.js');

const app = createApp();
const token = (peran = 'pengurus') =>
  `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const KODE = 'PG-2611-0001';
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const BARANG = { in: ['foto_barang', 'dokumen_pendukung'] };
const baris = {
  id: 55,
  kode: KODE,
  status: 'diajukan',
  jumlah: 1,
  nilai_acuan_snap: 5_500_000n,
  persen_snap: 80,
  pinjaman_min: 3_960_000n,
  pinjaman_maks: 4_400_000n,
  pinjaman_diminta: 4_000_000n,
  estimasi_bunga: 88_000n,
  estimasi_taksiran: 5_500_000n,
  anggota_id: 10,
  jenis_barang: { nama: 'Laptop' },
  merek: { nama: 'Asus' },
  transaksi: null,
  anggota: { kode_anggota: 'AG-0001', nama_sesuai_ktp: 'Budi', status_akun: 'aktif' },
};
const PARAM = {
  faktor_grade_a: '1',
  faktor_grade_b: '0.85',
  faktor_grade_c: '0.7',
  batas_kedatangan_hari: '7',
  maks_pengajuan_aktif: '3',
};

beforeEach(() => {
  vi.clearAllMocks();
  db.pengajuanGadai.findUnique.mockResolvedValue(baris);
  db.pengajuanGadai.count.mockResolvedValue(2);
  db.transaksiGadai.count.mockResolvedValue(1);
  db.berkas.findMany.mockResolvedValue([]);
  db.parameterGadai.findMany.mockResolvedValue(
    Object.entries(PARAM).map(([kunci, nilai]) => ({ kunci, nilai })),
  );
});

describe('GET /pengajuan/:kode (pengurus)', () => {
  it('menyertakan id foto & dokumen barang, tanpa KTP', async () => {
    db.berkas.findMany.mockResolvedValue([
      { id: 1, entitas: 'foto_barang', mime: 'image/jpeg' },
      { id: 2, entitas: 'foto_barang', mime: 'image/png' },
      { id: 3, entitas: 'dokumen_pendukung', mime: 'application/pdf' },
    ]);
    const res = await request(app).get(`/api/v1/pengajuan/${KODE}`).set('Authorization', token());
    expect(res.status).toBe(200);
    expect(res.body.anggota.nama_sesuai_ktp).toBe('Budi');
    expect(res.body.berkas).toEqual({
      foto: [
        { id: 1, mime: 'image/jpeg' },
        { id: 2, mime: 'image/png' },
      ],
      dokumen: [{ id: 3, mime: 'application/pdf' }],
    });
    expect(db.berkas.findMany.mock.calls[0][0].where).toEqual({ entitas_id: 55, entitas: BARANG });
  });

  it('saran pinjaman per grade (BR-31) dan data pemeriksaan otomatis', async () => {
    const res = await request(app).get(`/api/v1/pengajuan/${KODE}`).set('Authorization', token());
    // Acuan Rp5.500.000 × 1 unit × faktor grade × 80% jenis barang.
    expect(res.body.saran).toEqual({
      A: { faktor: 1, pinjaman: 4_400_000 },
      B: { faktor: 0.85, pinjaman: 3_740_000 },
      C: { faktor: 0.7, pinjaman: 3_080_000 },
    });
    expect(res.body.estimasi_taksiran).toBe(5_500_000);
    expect(res.body.anggota.status_akun).toBe('aktif');
    expect(res.body.pemeriksaan).toEqual({
      pengajuan_aktif: 2,
      gadai_aktif: 1,
      maks_pengajuan_aktif: 3,
      batas_kedatangan_hari: 7,
    });
    expect(db.pengajuanGadai.count.mock.calls[0][0].where).toEqual({
      anggota_id: 10,
      status: { in: ['diajukan', 'diterima'] },
    });
  });
});

describe('GET /pengajuan/:kode/berkas/:id (pengurus)', () => {
  const ambil = (id = 7, t = token()) =>
    request(app).get(`/api/v1/pengajuan/${KODE}/berkas/${id}`).set('Authorization', t);

  beforeEach(() => {
    db.berkas.findFirst.mockResolvedValue({ id: 7 });
    db.berkas.findUnique.mockResolvedValue({
      id: 7,
      mime: 'image/jpeg',
      ukuran: JPG.length,
      isi: encryptBuffer(JPG),
    });
  });

  it('isi asli terdekripsi, tidak disimpan peramban', async () => {
    const res = await ambil();
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('image/jpeg');
    expect(res.headers['cache-control']).toContain('no-store');
    expect(Buffer.from(res.body).equals(JPG)).toBe(true);
    // FR-46: akses foto/dokumen oleh pengurus tercatat.
    expect(db.jejakAudit.create.mock.calls[0][0].data).toMatchObject({
      entitas: 'Berkas',
      aksi: 'akses_berkas',
      pelaku_id: 7,
    });
  });

  it('berkas dicari hanya di pengajuan itu dan bukan KTP', async () => {
    await ambil();
    expect(db.berkas.findFirst.mock.calls[0][0].where).toEqual({
      id: 7,
      entitas_id: 55,
      entitas: BARANG,
    });
  });

  it('KTP atau berkas pengajuan lain → 404, isi tidak dibaca', async () => {
    db.berkas.findFirst.mockResolvedValue(null);
    expect((await ambil()).status).toBe(404);
    expect(db.berkas.findUnique).not.toHaveBeenCalled();
  });

  it('pengajuan tidak ada → 404', async () => {
    db.pengajuanGadai.findUnique.mockResolvedValue(null);
    expect((await ambil()).status).toBe(404);
    expect(db.berkas.findUnique).not.toHaveBeenCalled();
  });
});
