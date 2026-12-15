/**
 * Tes bukti transfer sisi anggota & daftar rekening (FR-47, FR-49, FR-50, BR-22 – BR-27).
 * Penanggung jawab: Hafizh. Prisma diganti tiruan; gambar memakai byte awal JPG palsu.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  anggota: { findUnique: vi.fn() },
  transaksiGadai: { findFirst: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
  buktiPembayaran: {
    count: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  rekeningKoperasi: { findFirst: vi.fn(), findMany: vi.fn() },
  berkas: { create: vi.fn(), update: vi.fn(), findUnique: vi.fn() },
  pembayaranBunga: { create: vi.fn(), aggregate: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { decryptBuffer, encryptBuffer } = await import('../src/utils/crypto.js');
const { hitungTagihan } = await import('../src/modules/bukti-bayar/bukti-bayar.service.js');

const app = createApp();
const token = (peran, id = 3) =>
  `Bearer ${jwt.sign({ id, peran, status_akun: 'aktif' }, env.jwtSecret, { noTimestamp: true })}`;
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const KODE = 'GD-2611-0005';
const gadai = (ubah = {}) => ({
  id: 5,
  kode: KODE,
  status: 'gadai_aktif',
  pinjaman_disetujui: 3_500_000n,
  bunga_persen: '2',
  tanggal_gadai: new Date('2026-11-10T03:00:00Z'),
  pembayaran_bunga: [],
  ...ubah,
});

/** Kirim bukti; `ubah` menimpa isian, gambar null = tanpa gambar. */
function kirim({ ubah = {}, gambar = JPG, peran = 'anggota' } = {}) {
  const isian = {
    jenis: 'bunga',
    jumlah_bulan: 1,
    rekening_tujuan_id: 1,
    nominal_transfer: 70_000,
    tanggal_transfer: '2026-12-09',
    catatan: '',
    ...ubah,
  };
  let req = request(app)
    .post(`/api/v1/transaksi/${KODE}/bukti-bayar`)
    .set('Authorization', token(peran));
  for (const [k, v] of Object.entries(isian)) req = req.field(k, String(v));
  return gambar ? req.attach('gambar', gambar, 'bukti.jpg') : req;
}
const get = (url, t = token('anggota')) =>
  request(app).get(`/api/v1${url}`).set('Authorization', t);

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-09T05:00:00Z') });
  db.$transaction.mockImplementation((fn) => fn(db));
  db.anggota.findUnique.mockResolvedValue({ status_akun: 'aktif' });
  db.transaksiGadai.findFirst.mockResolvedValue(gadai());
  db.transaksiGadai.updateMany.mockResolvedValue({ count: 1 });
  db.buktiPembayaran.count.mockResolvedValue(0);
  db.buktiPembayaran.findFirst.mockResolvedValue(null);
  db.buktiPembayaran.create.mockImplementation(({ data }) => ({ id: 77, kode: data.kode }));
  db.rekeningKoperasi.findFirst.mockResolvedValue({ id: 1 });
  db.berkas.create.mockResolvedValue({ id: 88 });
});
afterEach(() => vi.useRealTimers());

describe('hitungTagihan', () => {
  const tagihan = (t, p) => hitungTagihan(gadai(t), p);

  it('bunga 1 bulan dari 3,5 juta → 70.000, bulan ke-1', () =>
    expect(tagihan({}, { jenis: 'bunga', jumlah_bulan: 1, tanggal: '2026-12-09' })).toMatchObject({
      nominal: 70_000,
      pokok: 0,
      bulan_dari: 1,
      bulan_sampai: 1,
      jatuh_tempo_baru: '2027-01-10', // gadai 10 Nov: bulan ke-1 lunas → jatuh tempo maju ke 10 Jan
    }));

  it('bunga 3 bulan setelah 2 bulan dibayar → bulan ke-3–5', () =>
    expect(
      tagihan(
        { pembayaran_bunga: [{ bulan_sampai: 2 }] },
        { jenis: 'bunga', jumlah_bulan: 3, tanggal: '2026-12-09' },
      ),
    ).toMatchObject({
      nominal: 210_000,
      bulan_dari: 3,
      bulan_sampai: 5,
      jatuh_tempo_baru: '2027-05-10',
    }));

  it('tebus bulan pertama → 3.570.000', () =>
    expect(tagihan({}, { jenis: 'tebus', tanggal: '2026-12-09' }).nominal).toBe(3_570_000));

  it('tebus 5 juta, 3 bulan belum dibayar → 5.300.000', () =>
    expect(
      tagihan({ pinjaman_disetujui: 5_000_000n }, { jenis: 'tebus', tanggal: '2027-01-20' })
        .nominal,
    ).toBe(5_300_000));

  it('tebus 3 juta, bulan 1–2 dibayar, bulan ke-4 → 3.120.000', () =>
    expect(
      tagihan(
        { pinjaman_disetujui: 3_000_000n, pembayaran_bunga: [{ bulan_sampai: 2 }] },
        { jenis: 'tebus', tanggal: '2027-02-20' },
      ).nominal,
    ).toBe(3_120_000));

  it('tebus dihitung dari tanggal transfer, bukan hari ini (BR-25)', () => {
    const p = (tanggal) => tagihan({}, { jenis: 'tebus', tanggal }).nominal;
    expect(p('2026-12-10')).toBe(3_570_000);
    expect(p('2026-12-11')).toBe(3_640_000);
  });

  it('sudah bayar di muka → tebus tanpa bunga', () =>
    expect(
      tagihan(
        { pembayaran_bunga: [{ bulan_sampai: 6 }] },
        { jenis: 'tebus', tanggal: '2026-12-09' },
      ),
    ).toMatchObject({ nominal: 3_500_000, bunga: 0, bulan_dari: null, jatuh_tempo_baru: null }));
});

describe('GET /transaksi/:kode/tagihan', () => {
  it('milik sendiri → nominal; tanggal kosong = hari ini WIB', async () => {
    const res = await get(`/transaksi/${KODE}/tagihan?jenis=bunga&jumlah_bulan=2`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ kode: KODE, nominal: 140_000, tanggal: '2026-12-09' });
    expect(db.transaksiGadai.findFirst.mock.calls[0][0].where).toEqual({
      kode: KODE,
      anggota: { pengguna_id: 3 },
    });
  });

  it('bukan miliknya → 404; sudah ditebus → 409; isian salah → 400; pemilik → 403', async () => {
    db.transaksiGadai.findFirst.mockResolvedValueOnce(null);
    expect((await get(`/transaksi/${KODE}/tagihan?jenis=tebus`)).status).toBe(404);
    db.transaksiGadai.findFirst.mockResolvedValueOnce(gadai({ status: 'ditebus' }));
    expect((await get(`/transaksi/${KODE}/tagihan?jenis=tebus`)).status).toBe(409);
    for (const q of ['', '?jenis=bunga', '?jenis=bunga&jumlah_bulan=0', '?jenis=lain']) {
      expect((await get(`/transaksi/${KODE}/tagihan${q}`)).status).toBe(400);
    }
    expect((await get(`/transaksi/${KODE}/tagihan?jenis=tebus`, token('pemilik'))).status).toBe(
      403,
    );
  });

  it('alamat yang sama dipakai pengurus dengan query ?tanggal= saja (versi loket)', async () => {
    db.transaksiGadai.findUnique.mockResolvedValue(gadai());
    db.pembayaranBunga.aggregate.mockResolvedValue({ _max: { bulan_sampai: null } });
    const res = await get(`/transaksi/${KODE}/tagihan?tanggal=2026-12-09`, token('pengurus'));
    expect(res.status).toBe(200);
    expect(res.body.data.biaya_tebus).toBe(3_570_000);
    expect(db.transaksiGadai.findFirst).not.toHaveBeenCalled();
    // Anggota tidak bisa memakai query pengurus, dan tidak pernah sampai ke versi loket.
    db.transaksiGadai.findUnique.mockClear();
    expect((await get(`/transaksi/${KODE}/tagihan?tanggal=2026-12-09`)).status).toBe(400);
    expect(db.transaksiGadai.findUnique).not.toHaveBeenCalled();
  });
});

describe('POST /transaksi/:kode/bukti-bayar', () => {
  it('berhasil → 201 BP menunggu; gambar terenkripsi; jatuh tempo & pembayaran tidak berubah', async () => {
    const res = await kirim({ ubah: { catatan: 'Bayar bunga bulan 1' } });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      kode: 'BP-2612-0001',
      status: 'menunggu',
      nominal_tagihan: 70_000,
    });
    expect(db.buktiPembayaran.create.mock.calls[0][0].data).toMatchObject({
      transaksi_id: 5,
      rekening_tujuan_id: 1,
      berkas_id: 88,
      jenis: 'bunga',
      jumlah_bulan: 1,
      bulan_dari: 1,
      bulan_sampai: 1,
      nominal_tagihan_snap: 70_000n,
      nominal_transfer: 70_000n,
      tanggal_transfer: new Date('2026-12-09T00:00:00Z'),
      catatan: 'Bayar bunga bulan 1',
      status: 'menunggu',
    });
    const berkas = db.berkas.create.mock.calls[0][0].data;
    expect(berkas).toMatchObject({ entitas: 'bukti_transfer', mime: 'image/jpeg' });
    expect(berkas.isi.equals(JPG)).toBe(false);
    expect(decryptBuffer(berkas.isi).equals(JPG)).toBe(true);
    expect(db.berkas.update.mock.calls[0][0]).toEqual({
      where: { id: 88 },
      data: { entitas_id: 77 },
    });
    expect(db.pembayaranBunga.create).not.toHaveBeenCalled();
    expect(db.transaksiGadai.updateMany.mock.calls[0][0].data).toEqual({ status: 'gadai_aktif' });
  });

  it('bukti PDF diterima dan disimpan sebagai application/pdf', async () => {
    expect((await kirim({ gambar: Buffer.from('%PDF-1.4') })).status).toBe(201);
    expect(db.berkas.create.mock.calls[0][0].data.mime).toBe('application/pdf');
  });

  it('tebus: kolom bulan kosong', async () => {
    const res = await kirim({ ubah: { jenis: 'tebus', nominal_transfer: 3_570_000 } });
    expect(res.status).toBe(201);
    expect(db.buktiPembayaran.create.mock.calls[0][0].data).toMatchObject({
      jenis: 'tebus',
      jumlah_bulan: null,
      bulan_dari: null,
      bulan_sampai: null,
      nominal_tagihan_snap: 3_570_000n,
    });
  });

  it('tebus 3.563.500 (terpotong admin bank) → 400 nominal kurang, tidak tersimpan', async () => {
    const res = await kirim({ ubah: { jenis: 'tebus', nominal_transfer: 3_563_500 } });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0]).toMatchObject({ field: 'nominal_transfer' });
    expect(res.body.error.details[0].message).toContain('Nominal kurang');
    expect(res.body.error.details[0].message).toContain('Rp3.570.000');
    expect(db.berkas.create).not.toHaveBeenCalled();
  });

  it('nominal lebih dari tagihan → 400', async () =>
    expect((await kirim({ ubah: { nominal_transfer: 70_500 } })).status).toBe(400));

  it('nama pengirim & no. referensi opsional ikut tersimpan; kosong = null', async () => {
    await kirim({ ubah: { nama_pengirim: ' Budi Santoso ', no_referensi: 'REF123' } });
    expect(db.buktiPembayaran.create.mock.calls[0][0].data).toMatchObject({
      nama_pengirim: 'Budi Santoso',
      no_referensi: 'REF123',
    });
    db.buktiPembayaran.create.mockClear();
    await kirim();
    expect(db.buktiPembayaran.create.mock.calls[0][0].data).toMatchObject({
      nama_pengirim: null,
      no_referensi: null,
    });
    expect((await kirim({ ubah: { no_referensi: 'x'.repeat(41) } })).status).toBe(400);
  });

  it('bukti yang sudah pernah dipakai → 400 tanpa menyebut kode bukti lain', async () => {
    db.buktiPembayaran.findFirst.mockResolvedValueOnce({ kode: 'BP-2612-0003' });
    const res = await kirim({ ubah: { no_referensi: 'REF123' } });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0]).toMatchObject({ field: 'gambar' });
    expect(JSON.stringify(res.body)).not.toContain('BP-2612-0003');
    expect(db.buktiPembayaran.findFirst.mock.calls[0][0].where.OR).toEqual([
      { berkas: { sha256: expect.any(String) } },
      {
        nominal_transfer: 70_000n,
        tanggal_transfer: new Date('2026-12-09T00:00:00Z'),
        no_referensi: 'REF123',
      },
    ]);
    expect(db.berkas.create).not.toHaveBeenCalled();
  });

  it('masih ada bukti menunggu → 409', async () => {
    db.buktiPembayaran.count.mockResolvedValue(1);
    const res = await kirim();
    expect(res.status).toBe(409);
    expect(db.buktiPembayaran.create).not.toHaveBeenCalled();
  });

  it('gadai sudah ditebus → 409', async () => {
    db.transaksiGadai.updateMany.mockResolvedValue({ count: 0 });
    db.transaksiGadai.findFirst.mockResolvedValue(gadai({ status: 'ditebus' }));
    expect((await kirim()).status).toBe(409);
  });

  it('gadai orang lain → 404; rekening nonaktif → 400', async () => {
    db.transaksiGadai.findFirst.mockResolvedValueOnce(null);
    expect((await kirim()).status).toBe(404);
    db.rekeningKoperasi.findFirst.mockResolvedValue(null);
    const res = await kirim();
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('rekening_tujuan_id');
    expect(db.rekeningKoperasi.findFirst.mock.calls[0][0].where).toEqual({ id: 1, aktif: true });
  });

  it.each([
    [{ tanggal_transfer: '2026-12-10' }],
    [{ tanggal_transfer: '2026-11-31' }],
    [{ tanggal_transfer: '2026-11-09' }],
    [{ tanggal_transfer: '' }],
    [{ jumlah_bulan: 0 }],
    [{ nominal_transfer: 'abc' }],
    [{ catatan: 'x'.repeat(201) }],
  ])('isian %j → 400', async (ubah) => expect((await kirim({ ubah })).status).toBe(400));

  it('tanpa gambar → 400; isi bukan JPG/PNG/PDF → 415; lebih dari 2 MB → 400', async () => {
    expect((await kirim({ gambar: null })).status).toBe(400);
    expect((await kirim({ gambar: Buffer.from('GIF89a') })).status).toBe(415);
    expect((await kirim({ gambar: Buffer.alloc(2 * 1024 * 1024 + 1) })).status).toBe(400);
  });

  it('akun belum aktif → 403; pengurus → 403', async () => {
    db.anggota.findUnique.mockResolvedValue({ status_akun: 'menunggu' });
    expect((await kirim()).status).toBe(403);
    expect((await kirim({ peran: 'pengurus' })).status).toBe(403);
  });
});

describe('GET /bukti-bayar & gambar', () => {
  it('daftar hanya milik anggota dari token', async () => {
    db.buktiPembayaran.findMany.mockResolvedValue([
      {
        id: 77,
        kode: 'BP-2612-0001',
        jenis: 'bunga',
        jumlah_bulan: 1,
        bulan_dari: 1,
        bulan_sampai: 1,
        nominal_transfer: 70_000n,
        tanggal_transfer: new Date('2026-12-09T00:00:00Z'),
        catatan: null,
        status: 'ditolak',
        alasan_tolak: 'Gambar tidak terbaca.',
        diverifikasi_pada: null,
        dibuat_pada: new Date(),
        transaksi: { kode: KODE, nama_barang_snap: 'Laptop Asus' },
        rekening_tujuan: { nama_bank: 'BRI', nomor_rekening: '0123456789' },
        pembayaran_bunga: null,
      },
    ]);
    const res = await get(`/bukti-bayar?transaksi=${KODE}&anggota_id=99`);
    expect(res.status).toBe(200);
    expect(res.body.data[0]).toMatchObject({
      kode: 'BP-2612-0001',
      nominal_transfer: 70_000,
      tanggal_transfer: '2026-12-09',
      alasan_tolak: 'Gambar tidak terbaca.',
      kode_gadai: KODE,
      kode_kuitansi: null,
      pembayaran_dibatalkan: false,
    });
    expect(db.buktiPembayaran.findMany.mock.calls[0][0].where).toEqual({
      transaksi: { anggota: { pengguna_id: 3 }, kode: KODE },
    });
    // Pengurus mendapat daftar verifikasi di alamat yang sama (bukti-bayar.verifikasi.test.js).
    expect((await get('/bukti-bayar', token('pemilik'))).status).toBe(403);
  });

  it('bukti tebus diterima: nomor kuitansi dari penebusan; tebus dibatalkan ditandai', async () => {
    const bukti = (penebusan) => ({
      id: 78,
      kode: 'BP-2612-0002',
      jenis: 'tebus',
      nominal_transfer: 3_570_000n,
      tanggal_transfer: new Date('2026-12-09T00:00:00Z'),
      sumber: 'loket',
      status: 'diterima',
      transaksi: { kode: KODE, nama_barang_snap: 'Laptop Asus' },
      rekening_tujuan: { nama_bank: 'BRI', nomor_rekening: '0123456789' },
      pembayaran_bunga: null,
      penebusan,
    });
    db.buktiPembayaran.findMany.mockResolvedValue([
      bukti({ kode_kuitansi: 'KW-261209-001', status: 'valid' }),
      bukti({ kode_kuitansi: 'KW-261209-002', status: 'batal' }),
    ]);
    const { body } = await get('/bukti-bayar');
    expect(body.data[0]).toMatchObject({
      sumber: 'loket',
      kode_kuitansi: 'KW-261209-001',
      pembayaran_dibatalkan: false,
    });
    expect(body.data[1]).toMatchObject({ pembayaran_dibatalkan: true });
  });

  it('gambar: pemilik & pengurus 200, anggota lain 403, tidak ada 404', async () => {
    db.buktiPembayaran.findUnique.mockResolvedValue({
      berkas_id: 88,
      transaksi: { anggota: { pengguna_id: 3 } },
    });
    db.berkas.findUnique.mockResolvedValue({
      id: 88,
      mime: 'image/jpeg',
      ukuran: JPG.length,
      isi: encryptBuffer(JPG),
    });
    const milik = await get('/bukti-bayar/77/gambar');
    expect(milik.status).toBe(200);
    expect(milik.body.equals(JPG)).toBe(true);
    expect(milik.headers['cache-control']).toContain('no-store');
    expect((await get('/bukti-bayar/77/gambar', token('pengurus', 1))).status).toBe(200);
    expect((await get('/bukti-bayar/77/gambar', token('anggota', 4))).status).toBe(403);
    expect((await get('/bukti-bayar/77/gambar', token('pemilik', 2))).status).toBe(403);
    db.buktiPembayaran.findUnique.mockResolvedValue(null);
    expect((await get('/bukti-bayar/78/gambar')).status).toBe(404);
  });
});

describe('GET /rekening-koperasi', () => {
  it('anggota hanya yang aktif, pengurus semua, tanpa token 401', async () => {
    db.rekeningKoperasi.findMany.mockResolvedValue([]);
    await get('/rekening-koperasi');
    await get('/rekening-koperasi', token('pengurus'));
    const where = db.rekeningKoperasi.findMany.mock.calls.map(([a]) => a.where);
    expect(where).toEqual([{ aktif: true }, {}]);
    expect((await request(app).get('/api/v1/rekening-koperasi')).status).toBe(401);
  });
});
