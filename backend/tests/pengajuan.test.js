/**
 * Tes pengajuan gadai sisi anggota (FR-34, FR-35, BR-11 – BR-16).
 * Penanggung jawab: Hafizh. Prisma diganti tiruan; berkas memakai byte awal JPG/PDF palsu.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  anggota: { findUnique: vi.fn() },
  merekBarang: { findUnique: vi.fn() },
  modelBarang: { findFirst: vi.fn() },
  parameterGadai: { findMany: vi.fn() },
  pengajuanGadai: {
    count: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    updateMany: vi.fn(),
  },
  transaksiGadai: { count: vi.fn() },
  berkas: { createMany: vi.fn(), findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));
// Kedaluwarsa otomatis dites terpisah di pengajuan-kedaluwarsa.test.js.
vi.mock('../src/modules/pengajuan/pengajuan.kedaluwarsa.js', () => ({
  tandaiKedaluwarsa: vi.fn(),
}));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { encryptBuffer } = await import('../src/utils/crypto.js');

const app = createApp();
const tokenDari = (peran) =>
  `Bearer ${jwt.sign({ id: 3, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const token = tokenDari('anggota');

const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const PDF = Buffer.from('%PDF-1.4 contoh');
const EXE = Buffer.from('MZ bukan gambar');

/** Kirim pengajuan; `ubah` menimpa isian, `foto`/`dokumen` mengganti berkas. */
function kirim({ ubah = {}, foto = [JPG, JPG, JPG], dokumen = [PDF] } = {}) {
  const isian = {
    jenis_barang_id: 1,
    merek_id: 2,
    jumlah: 1,
    deskripsi: 'Laptop Asus, mulus, lengkap dengan charger',
    pinjaman_diminta: 4_000_000,
    setuju: true,
    ...ubah,
  };
  let req = request(app).post('/api/v1/pengajuan').set('Authorization', token);
  for (const [k, v] of Object.entries(isian)) req = req.field(k, String(v));
  foto.forEach((b, i) => (req = req.attach('foto', b, `foto${i}.jpg`)));
  dokumen.forEach((b, i) => (req = req.attach('dokumen', b, `dok${i}.pdf`)));
  return req;
}

beforeEach(() => {
  vi.clearAllMocks();
  db.$transaction.mockImplementation((fn) => fn(db));
  db.anggota.findUnique.mockResolvedValue({ id: 10, status_akun: 'aktif' });
  db.parameterGadai.findMany.mockResolvedValue([
    { kunci: 'bunga_persen', nilai: '2' },
    { kunci: 'faktor_pinjaman_min', nilai: '0.9' },
    { kunci: 'maks_pengajuan_aktif', nilai: '3' },
  ]);
  db.merekBarang.findUnique.mockResolvedValue({
    nama: 'Asus',
    nilai_acuan: 5_500_000n,
    aktif: true,
    jenis_barang: {
      id: 1,
      nama: 'Laptop',
      aktif: true,
      satuan: 'unit',
      pakai_tahun: true,
      persen_pinjaman_maks: '80',
    },
  });
  db.pengajuanGadai.count.mockResolvedValue(0);
  db.transaksiGadai.count.mockResolvedValue(0);
  db.pengajuanGadai.findFirst.mockResolvedValue(null);
  db.pengajuanGadai.create.mockResolvedValue({ id: 55 });
});

describe('POST /pengajuan', () => {
  it('berhasil → 201 PG berstatus diajukan, snapshot & 4 berkas tersimpan', async () => {
    const res = await kirim();
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      status: 'diajukan',
      pinjaman_maks: 4_400_000,
      pinjaman_min: 3_960_000,
      sumber_acuan: 'merek',
    });
    expect(res.body.kode).toMatch(/^PG-\d{4}-0001$/);
    const data = db.pengajuanGadai.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      anggota_id: 10,
      nama_barang_snap: 'Laptop Asus',
      nilai_acuan_snap: 5_500_000n,
      pinjaman_diminta: 4_000_000n,
      nilai_acuan_model_id: null,
      status: 'diajukan',
    });
    expect(data).not.toHaveProperty('model_id');
    expect(data).not.toHaveProperty('status_terima_snap');
    const berkas = db.berkas.createMany.mock.calls[0][0].data;
    expect(berkas.map((b) => b.entitas)).toEqual([
      'foto_barang',
      'foto_barang',
      'foto_barang',
      'dokumen_pendukung',
    ]);
    expect(berkas.every((b) => b.entitas_id === 55)).toBe(true);
  });

  it('nama barang: merek tidak diulang bila nama model diawali merek', async () => {
    db.merekBarang.findUnique.mockResolvedValue({
      nama: 'HP',
      nilai_acuan: 4_500_000n,
      aktif: true,
      jenis_barang: {
        id: 1,
        nama: 'Laptop',
        aktif: true,
        satuan: 'unit',
        pakai_tahun: true,
        persen_pinjaman_maks: '80',
      },
    });
    db.modelBarang.findFirst.mockResolvedValue({
      nama: 'HP 240 G7',
      nilai_acuan: [{ id: 7, tahun: 2022, nilai_acuan: 4_500_000n, aktif: true }],
    });
    const res = await kirim({
      ubah: { model_id: 9, tahun_barang: 2022, pinjaman_diminta: 3_500_000 },
    });
    expect(res.status).toBe(201);
    expect(db.pengajuanGadai.create.mock.calls[0][0].data.nama_barang_snap).toBe(
      'Laptop HP 240 G7',
    );
  });

  it('merek punya model tetapi model tidak dikirim → 400, tidak tersimpan', async () => {
    const merek = await db.merekBarang.findUnique();
    db.merekBarang.findUnique.mockResolvedValue({ ...merek, _count: { model: 3 } });
    const res = await kirim();
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('model_id');
    expect(db.pengajuanGadai.create).not.toHaveBeenCalled();
  });

  it('akun belum aktif → 403', async () => {
    db.anggota.findUnique.mockResolvedValue({ id: 10, status_akun: 'menunggu' });
    expect((await kirim()).status).toBe(403);
  });

  it('peran pengurus → 403', async () => {
    const res = await request(app)
      .post('/api/v1/pengajuan')
      .set('Authorization', tokenDari('pengurus'));
    expect(res.status).toBe(403);
  });

  it('sudah 3 pengajuan aktif → 409 (BR-13)', async () => {
    db.pengajuanGadai.count.mockResolvedValue(3);
    const res = await kirim();
    expect(res.status).toBe(409);
    expect(db.pengajuanGadai.create).not.toHaveBeenCalled();
  });

  it('gadai aktif ikut dihitung kuota: 2 gadai aktif + 1 pengajuan → 409', async () => {
    db.transaksiGadai.count.mockResolvedValue(2);
    db.pengajuanGadai.count.mockResolvedValue(1);
    const res = await kirim();
    expect(res.status).toBe(409);
    expect(res.body.error.message).toContain('2 gadai aktif dan 1 pengajuan berjalan');
    expect(db.pengajuanGadai.create).not.toHaveBeenCalled();
  });

  it('2 gadai aktif tanpa pengajuan masih boleh mengajukan 1', async () => {
    db.transaksiGadai.count.mockResolvedValue(2);
    const res = await kirim();
    expect(res.status).toBe(201);
  });

  it('pinjaman di bawah minimal → 400 dengan pesan rupiah', async () => {
    const res = await kirim({ ubah: { pinjaman_diminta: 3_000_000 } });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0]).toEqual({
      field: 'pinjaman_diminta',
      message: 'Pinjaman minimal adalah Rp3.960.000',
    });
  });

  it('pinjaman di atas maksimal → 400', async () => {
    const res = await kirim({ ubah: { pinjaman_diminta: 4_400_001 } });
    expect(res.body.error.details[0].message).toBe('Pinjaman maksimal adalah Rp4.400.000');
  });

  it('merek bukan milik jenis yang dipilih → 400', async () => {
    const res = await kirim({ ubah: { jenis_barang_id: 9 } });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('merek_id');
  });

  it('tanpa persetujuan & deskripsi pendek → 400 per kolom', async () => {
    const res = await kirim({ ubah: { setuju: false, deskripsi: 'pendek' } });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.field).sort()).toEqual(['deskripsi', 'setuju']);
  });

  it('foto bukan 3 atau dokumen kosong → 400', async () => {
    const res = await kirim({ foto: [JPG, JPG], dokumen: [] });
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.field)).toEqual(['foto', 'dokumen']);
  });

  it('foto berisi program, bukan gambar → 415', async () => {
    const res = await kirim({ foto: [JPG, JPG, EXE] });
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('BERKAS_TIDAK_VALID');
  });

  it('lebih dari 3 foto → 400 BERKAS_TIDAK_VALID', async () => {
    const res = await kirim({ foto: [JPG, JPG, JPG, JPG] });
    expect(res.status).toBe(400);
    // Pesan menyebut kolom foto (TC-035).
    expect(res.body.error).toMatchObject({
      code: 'BERKAS_TIDAK_VALID',
      details: [{ field: 'foto', message: 'Unggah tepat 3 foto barang.' }],
    });
  });

  it('foto lebih dari 2 MB → 400 BERKAS_TIDAK_VALID', async () => {
    const besar = Buffer.concat([JPG, Buffer.alloc(3 * 1024 * 1024)]);
    const res = await kirim({ foto: [JPG, JPG, besar] });
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('Ukuran berkas maksimal 2 MB.');
  });
});

describe('GET /pengajuan & /pengajuan/:kode', () => {
  const baris = {
    id: 55,
    kode: 'PG-2611-0001',
    status: 'diajukan',
    jumlah: '1',
    nilai_acuan_snap: 5_500_000n,
    persen_snap: '80',
    pinjaman_min: 3_960_000n,
    pinjaman_maks: 4_400_000n,
    pinjaman_diminta: 4_000_000n,
    estimasi_bunga: 88_000n,
    jenis_barang: { nama: 'Laptop', satuan: 'unit' },
    merek: { nama: 'Asus' },
    nilai_acuan_model: { model_id: 40 },
    transaksi: null,
  };

  it('daftar hanya milik anggota sendiri, angka sudah jadi number', async () => {
    db.pengajuanGadai.findMany.mockResolvedValue([baris]);
    const res = await request(app).get('/api/v1/pengajuan').set('Authorization', token);
    expect(res.status).toBe(200);
    expect(db.pengajuanGadai.findMany.mock.calls[0][0].where).toEqual({ anggota_id: 10 });
    expect(res.body.maks_aktif).toBe(3);
    expect(res.body.gadai_aktif).toBe(0);
    expect(res.body.pengajuan[0]).toMatchObject({
      pinjaman_diminta: 4_000_000,
      persen: 80,
      model_id: 40, // diturunkan dari baris nilai acuan
    });
    expect(res.body.pengajuan[0]).not.toHaveProperty('kelompok');
  });

  it('detail milik orang lain → 404', async () => {
    const res = await request(app)
      .get('/api/v1/pengajuan/PG-2611-0001')
      .set('Authorization', token);
    expect(res.status).toBe(404);
  });

  it('detail menyertakan id foto & dokumen, tanpa KTP', async () => {
    db.pengajuanGadai.findFirst.mockResolvedValue(baris);
    db.berkas.findMany.mockResolvedValue([
      { id: 1, entitas: 'foto_barang', mime: 'image/jpeg' },
      { id: 2, entitas: 'dokumen_pendukung', mime: 'application/pdf' },
    ]);
    const res = await request(app)
      .get('/api/v1/pengajuan/PG-2611-0001')
      .set('Authorization', token);
    expect(res.body.berkas).toEqual({
      foto: [{ id: 1, mime: 'image/jpeg' }],
      dokumen: [{ id: 2, mime: 'application/pdf' }],
    });
    expect(db.berkas.findMany.mock.calls[0][0].where).toEqual({
      entitas_id: 55,
      entitas: { in: ['foto_barang', 'dokumen_pendukung'] },
    });
  });

  it('kode asal-asalan → 400', async () => {
    const res = await request(app).get('/api/v1/pengajuan/abc').set('Authorization', token);
    expect(res.status).toBe(400);
  });
});

describe('GET /pengajuan/:kode/berkas/:id', () => {
  const ambil = (id = 7, t = token) =>
    request(app).get(`/api/v1/pengajuan/PG-2611-0001/berkas/${id}`).set('Authorization', t);

  beforeEach(() => {
    db.pengajuanGadai.findFirst.mockResolvedValue({ id: 55 });
    db.berkas.findFirst.mockResolvedValue({ id: 7 });
    db.berkas.findUnique.mockResolvedValue({
      id: 7,
      mime: 'image/jpeg',
      ukuran: JPG.length,
      isi: encryptBuffer(JPG),
    });
  });

  it('pemilik → isi asli terdekripsi dan tidak disimpan peramban', async () => {
    const res = await ambil();
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('image/jpeg');
    expect(res.headers['cache-control']).toContain('no-store');
    expect(Buffer.from(res.body).equals(JPG)).toBe(true);
  });

  it('berkas dicari hanya di pengajuan itu dan bukan KTP', async () => {
    await ambil();
    expect(db.pengajuanGadai.findFirst.mock.calls[0][0].where).toEqual({
      kode: 'PG-2611-0001',
      anggota_id: 10,
    });
    expect(db.berkas.findFirst.mock.calls[0][0].where).toEqual({
      id: 7,
      entitas_id: 55,
      entitas: { in: ['foto_barang', 'dokumen_pendukung'] },
    });
  });

  it('pengajuan milik orang lain → 404, berkas tidak dibaca', async () => {
    db.pengajuanGadai.findFirst.mockResolvedValue(null);
    expect((await ambil()).status).toBe(404);
    expect(db.berkas.findUnique).not.toHaveBeenCalled();
  });

  it('KTP atau berkas pengajuan lain → 404, berkas tidak dibaca', async () => {
    db.berkas.findFirst.mockResolvedValue(null);
    expect((await ambil()).status).toBe(404);
    expect(db.berkas.findUnique).not.toHaveBeenCalled();
  });

  // Pengurus punya jalur sendiri (tes di pengajuan-berkas-pengurus.test.js).
  it('tanpa token → 401, pemilik → 403, id bukan angka → 400', async () => {
    const tanpa = await request(app).get('/api/v1/pengajuan/PG-2611-0001/berkas/7');
    expect(tanpa.status).toBe(401);
    expect((await ambil(7, tokenDari('pemilik'))).status).toBe(403);
    expect((await ambil('abc')).status).toBe(400);
  });
});

describe('PATCH /pengajuan/:kode/batal', () => {
  const batal = () =>
    request(app).patch('/api/v1/pengajuan/PG-2611-0001/batal').set('Authorization', token);

  it('status diajukan → dibatalkan', async () => {
    db.pengajuanGadai.updateMany.mockResolvedValue({ count: 1 });
    const res = await batal();
    expect(res.body).toEqual({ kode: 'PG-2611-0001', status: 'dibatalkan' });
    expect(db.pengajuanGadai.updateMany.mock.calls[0][0].where).toMatchObject({
      anggota_id: 10,
      status: 'diajukan',
    });
  });

  it('sudah diterima → 409', async () => {
    db.pengajuanGadai.updateMany.mockResolvedValue({ count: 0 });
    db.pengajuanGadai.findFirst.mockResolvedValue({ id: 55 });
    expect((await batal()).status).toBe(409);
  });

  it('bukan miliknya → 404', async () => {
    db.pengajuanGadai.updateMany.mockResolvedValue({ count: 0 });
    expect((await batal()).status).toBe(404);
  });
});
