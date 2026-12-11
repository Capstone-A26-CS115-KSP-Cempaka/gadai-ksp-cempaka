/**
 * Tes pembayaran bunga, penebusan, riwayat transaksi (FR-13, FR-14, FR-15, BR-02, BR-03, BR-05):
 * nominal dihitung ulang server, tanpa bayar sebagian, Idempotency-Key, jejak audit. Prisma tiruan.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import fs from 'node:fs';
import path from 'node:path';

/** Nama kolom satu model di schema.prisma (Prisma tiruan tidak menolak kolom yang tidak ada). */
const kolomModel = (model) => {
  const skema = fs.readFileSync(
    path.resolve(import.meta.dirname, '../prisma/schema.prisma'),
    'utf8',
  );
  const blok = skema.match(new RegExp(`model ${model} \\{([\\s\\S]*?)\\n\\}`))[1];
  return blok
    .split('\n')
    .map((b) => b.trim().split(/\s+/)[0])
    .filter((k) => /^[a-z_]+$/.test(k));
};

const db = vi.hoisted(() => ({
  transaksiGadai: { findUnique: vi.fn(), updateMany: vi.fn() },
  pembayaranBunga: { aggregate: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
  penebusan: { findFirst: vi.fn(), create: vi.fn() },
  buktiPembayaran: { findFirst: vi.fn() },
  jejakAudit: { create: vi.fn() },
  kunciIdempoten: {
    create: vi.fn(),
    findUnique: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    deleteMany: vi.fn(),
  },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
  $executeRaw: vi.fn(), // sp_getapplock nomor kuitansi
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));
const pemicu = vi.hoisted(() => ({ perbaruiPrediksi: vi.fn() }));
vi.mock('../src/modules/prediksi/prediksi.service.js', async (asli) => ({
  ...(await asli()),
  perbaruiPrediksi: pemicu.perbaruiPrediksi, // FR-19: prediksi diperbarui setelah kejadian
}));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { awalanKuitansi, kuitansiBerikutnya, waktuBayar } =
  await import('../src/modules/transaksi/transaksi.service.js');

const app = createApp();
const token = (peran) =>
  `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const KODE = 'GD-2611-0005';

// Digadai 10 Nov 2026 10.00 WIB, pinjaman Rp3.500.000, bunga 2%.
const transaksi = (ubah = {}) => ({
  id: 99,
  kode: KODE,
  status: 'gadai_aktif',
  tanggal_gadai: new Date('2026-11-10T03:00:00Z'),
  jatuh_tempo: new Date('2026-12-10T00:00:00Z'),
  pinjaman_disetujui: 3_500_000n,
  bunga_persen: 2,
  ...ubah,
});
// Nominal yang dilihat pengurus = Rp70.000 × bulan (klien selalu mengirimnya).
const denganNominal = (body) =>
  Number.isInteger(body.jumlah_bulan) && body.nominal === undefined
    ? { ...body, nominal: 70_000 * body.jumlah_bulan }
    : body;
const bayar = (body, peran = 'pengurus', kunci) => {
  const r = request(app)
    .post(`/api/v1/transaksi/${KODE}/pembayaran`)
    .set('Authorization', token(peran));
  if (kunci) r.set('Idempotency-Key', kunci);
  return r.send(denganNominal(body));
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-09T02:00:00Z')); // 9 Des 09.00 WIB
  db.$transaction.mockImplementation((fn) => fn(db));
  db.transaksiGadai.findUnique.mockResolvedValue(transaksi());
  db.transaksiGadai.updateMany.mockResolvedValue({ count: 1 });
  db.pembayaranBunga.aggregate.mockResolvedValue({ _max: { bulan_sampai: null } });
  db.pembayaranBunga.findFirst.mockResolvedValue(null);
  db.pembayaranBunga.create.mockResolvedValue({ id: 41 });
  db.penebusan.findFirst.mockResolvedValue(null);
  db.penebusan.create.mockResolvedValue({ id: 5 });
  db.buktiPembayaran.findFirst.mockResolvedValue(null);
  db.jejakAudit.create.mockResolvedValue({});
  db.kunciIdempoten.create.mockResolvedValue({});
  db.kunciIdempoten.update.mockResolvedValue({});
  db.kunciIdempoten.delete.mockResolvedValue({});
  db.kunciIdempoten.deleteMany.mockResolvedValue({ count: 0 });
});
afterEach(() => vi.useRealTimers());

describe('POST /transaksi/:kode/pembayaran', () => {
  it('Rp3.500.000 × 1 bulan = Rp70.000, jatuh tempo maju 1 bulan, kuitansi KW', async () => {
    const res = await bayar({ jumlah_bulan: 1 });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      kuitansi: 'KW-261209-001',
      nominal: 70_000,
      bulan_dari: 1,
      bulan_sampai: 1,
      metode: 'tunai',
      jatuh_tempo: '2027-01-10',
      tanggal_bayar: '2026-12-09T09:00:00+07:00',
    });
    const data = db.pembayaranBunga.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      transaksi_id: 99,
      nominal: 70_000n,
      status: 'valid',
      dicatat_oleh: 7,
    });
    const kolom = kolomModel('PembayaranBunga');
    expect(Object.keys(data).filter((k) => !kolom.includes(k))).toEqual([]);
    expect(db.jejakAudit.create.mock.calls[0][0].data).toMatchObject({
      entitas: 'PembayaranBunga',
      entitas_id: 41,
      aksi: 'simpan',
      pelaku_id: 7,
    });
    expect(db.transaksiGadai.updateMany.mock.calls[0][0]).toEqual({
      where: {
        id: 99,
        status: 'gadai_aktif',
        jatuh_tempo: new Date('2026-12-10T00:00:00Z'),
        pinjaman_disetujui: 3_500_000n,
      },
      data: { jatuh_tempo: new Date('2027-01-10T00:00:00Z') },
    });
  });

  it('bayar di muka 3 bulan melanjutkan bulan terbayar sebelumnya', async () => {
    db.pembayaranBunga.aggregate.mockResolvedValue({ _max: { bulan_sampai: 2 } });
    db.pembayaranBunga.findFirst.mockResolvedValue({ kode_kuitansi: 'KW-261209-004' });
    const res = await bayar({ jumlah_bulan: 3 });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      kuitansi: 'KW-261209-005',
      nominal: 210_000,
      bulan_dari: 3,
      bulan_sampai: 5,
      metode: 'tunai',
      jatuh_tempo: '2027-05-10', // terbayar 5 bulan → gadai + 6 bulan
    });
    expect(pemicu.perbaruiPrediksi).toHaveBeenCalledWith(99);
  });

  it('nomor kuitansi melanjutkan urutan harian bersama penebusan', async () => {
    db.pembayaranBunga.findFirst.mockResolvedValue({ kode_kuitansi: 'KW-261209-002' });
    db.penebusan.findFirst.mockResolvedValue({ kode_kuitansi: 'KW-261209-007' });
    expect((await bayar({ jumlah_bulan: 1 })).body.data.kuitansi).toBe('KW-261209-008');
  });

  it('uang diterima Rp100.000 untuk tagihan Rp70.000 → kembalian Rp30.000', async () => {
    const res = await bayar({ jumlah_bulan: 1, uang_diterima: 100_000 });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ uang_diterima: 100_000, kembalian: 30_000 });
  });

  it('uang diterima kurang dari tagihan → 400, tidak ada bayar sebagian', async () => {
    const res = await bayar({ jumlah_bulan: 1, uang_diterima: 50_000 });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0]).toMatchObject({ field: 'uang_diterima' });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('nominal dari klien beda dengan hitungan server → 409, tidak ada yang disimpan', async () => {
    const res = await bayar({ jumlah_bulan: 2, nominal: 70_000 });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/Rp140\.000/);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('Idempotency-Key: kunci baru disimpan bersama respons; kunci sama → respons pertama, tidak mencatat ulang', async () => {
    const pertama = await bayar({ jumlah_bulan: 1 }, 'pengurus', 'klik-bayar-0001');
    expect(pertama.status).toBe(201);
    expect(db.kunciIdempoten.create.mock.calls[0][0].data).toEqual({
      kunci: 'klik-bayar-0001',
      pengguna_id: 7,
      rute: `POST /api/v1/transaksi/${KODE}/pembayaran`,
    });
    const simpan = db.kunciIdempoten.update.mock.calls[0][0];
    expect(simpan.data.status_http).toBe(201);

    vi.clearAllMocks();
    db.kunciIdempoten.create.mockRejectedValue(Object.assign(new Error('unik'), { code: 'P2002' }));
    db.kunciIdempoten.findUnique.mockResolvedValue({
      kunci: 'klik-bayar-0001',
      pengguna_id: 7,
      rute: `POST /api/v1/transaksi/${KODE}/pembayaran`,
      status_http: 201,
      respons: simpan.data.respons,
    });
    const ulang = await bayar({ jumlah_bulan: 1 }, 'pengurus', 'klik-bayar-0001');
    expect(ulang.status).toBe(201);
    expect(ulang.headers['idempotent-replay']).toBe('true');
    expect(ulang.body).toEqual(pertama.body);
    expect(db.pembayaranBunga.create).not.toHaveBeenCalled();
  });

  it('Idempotency-Key masih diproses → 409; gagal → kunci dilepas agar bisa dicoba lagi', async () => {
    db.kunciIdempoten.create.mockRejectedValueOnce(
      Object.assign(new Error('unik'), { code: 'P2002' }),
    );
    db.kunciIdempoten.findUnique.mockResolvedValue({
      kunci: 'klik-bayar-0002',
      pengguna_id: 7,
      rute: `POST /api/v1/transaksi/${KODE}/pembayaran`,
      status_http: null,
      dibuat_pada: new Date(),
    });
    expect((await bayar({ jumlah_bulan: 1 }, 'pengurus', 'klik-bayar-0002')).status).toBe(409);
    expect(db.pembayaranBunga.create).not.toHaveBeenCalled();

    db.transaksiGadai.updateMany.mockResolvedValue({ count: 0 });
    expect((await bayar({ jumlah_bulan: 1 }, 'pengurus', 'klik-bayar-0003')).status).toBe(409);
    expect(db.kunciIdempoten.delete).toHaveBeenCalledWith({ where: { kunci: 'klik-bayar-0003' } });
  });

  it('Idempotency-Key macet > 2 menit (server mati di tengah) → diambil alih dan diproses', async () => {
    const lama = new Date(Date.now() - 3 * 60_000);
    db.kunciIdempoten.create
      .mockRejectedValueOnce(Object.assign(new Error('unik'), { code: 'P2002' }))
      .mockResolvedValueOnce({});
    db.kunciIdempoten.findUnique.mockResolvedValue({
      kunci: 'klik-bayar-0004',
      pengguna_id: 7,
      rute: `POST /api/v1/transaksi/${KODE}/pembayaran`,
      status_http: null,
      dibuat_pada: lama,
    });
    const res = await bayar({ jumlah_bulan: 1 }, 'pengurus', 'klik-bayar-0004');
    expect(res.status).toBe(201);
    expect(db.kunciIdempoten.deleteMany).toHaveBeenCalledWith({
      where: { kunci: 'klik-bayar-0004', status_http: null, dibuat_pada: lama },
    });
    expect(db.pembayaranBunga.create).toHaveBeenCalledTimes(1);
  });

  it('BR-03: gadai 31 Jan → jatuh tempo 28 Feb, lalu 31 Mar', async () => {
    vi.setSystemTime(new Date('2027-02-20T02:00:00Z'));
    db.transaksiGadai.findUnique.mockResolvedValue(
      transaksi({
        tanggal_gadai: new Date('2027-01-31T03:00:00Z'),
        jatuh_tempo: new Date('2027-02-28T00:00:00Z'),
      }),
    );
    const res = await bayar({ jumlah_bulan: 1 });
    expect(res.body.data.jatuh_tempo).toBe('2027-03-31');
  });

  it('tanggal bayar lampau disimpan pukul 00.00 WIB dan kuitansi memakai tanggal itu', async () => {
    const res = await bayar({ jumlah_bulan: 1, tanggal_bayar: '2026-12-01', catatan: '' });
    expect(res.status).toBe(201);
    expect(res.body.data.kuitansi).toBe('KW-261201-001');
    expect(db.pembayaranBunga.create.mock.calls[0][0].data.tanggal_bayar.toISOString()).toBe(
      '2026-11-30T17:00:00.000Z',
    );
  });

  it('transaksi Ditebus → 409, tidak ada yang disimpan', async () => {
    db.transaksiGadai.findUnique.mockResolvedValue(transaksi({ status: 'ditebus' }));
    const res = await bayar({ jumlah_bulan: 1 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('KONFLIK');
    expect(db.$transaction).not.toHaveBeenCalled();
    expect(pemicu.perbaruiPrediksi).not.toHaveBeenCalled();
  });

  it('dicatat bersamaan (jatuh tempo sudah berubah) → 409 tanpa membuat pembayaran', async () => {
    db.transaksiGadai.updateMany.mockResolvedValue({ count: 0 });
    const res = await bayar({ jumlah_bulan: 1 });
    expect(res.status).toBe(409);
    expect(db.pembayaranBunga.create).not.toHaveBeenCalled();
    expect(pemicu.perbaruiPrediksi).not.toHaveBeenCalled();
  });

  it('masih ada bukti transfer Menunggu → 409, tunai tidak dicatat', async () => {
    db.buktiPembayaran.findFirst.mockResolvedValue({ kode: 'BP-2612-0001' });
    const res = await bayar({ jumlah_bulan: 1 });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toContain('BP-2612-0001');
    expect(db.transaksiGadai.updateMany).not.toHaveBeenCalled();
    expect(db.pembayaranBunga.create).not.toHaveBeenCalled();
  });

  it('kuitansi bentrok (P2002) → 409', async () => {
    db.pembayaranBunga.create.mockRejectedValue(
      Object.assign(new Error('unik'), { code: 'P2002' }),
    );
    expect((await bayar({ jumlah_bulan: 1 })).status).toBe(409);
  });

  it.each([
    [{}, 'jumlah_bulan'],
    [{ jumlah_bulan: 0 }, 'jumlah_bulan'],
    [{ jumlah_bulan: 13 }, 'jumlah_bulan'],
    [{ jumlah_bulan: 1.5 }, 'jumlah_bulan'],
    [{ jumlah_bulan: 1, nominal: -1 }, 'nominal'],
    [{ jumlah_bulan: 1, uang_diterima: 'banyak' }, 'uang_diterima'],
    [{ jumlah_bulan: 1, tanggal_bayar: '2026-12-10' }, 'tanggal_bayar'],
    [{ jumlah_bulan: 1, tanggal_bayar: '09-12-2026' }, 'tanggal_bayar'],
  ])('body %j → 400 di %s', async (body, field) => {
    const res = await bayar(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDASI_GAGAL');
    expect(res.body.error.details.map((d) => d.field)).toContain(field);
  });

  it('tanggal bayar sebelum tanggal gadai → 400', async () => {
    const res = await bayar({ jumlah_bulan: 1, tanggal_bayar: '2026-11-09' });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('tanggal_bayar');
  });

  it('kode tidak ada → 404; kode salah format → 400', async () => {
    db.transaksiGadai.findUnique.mockResolvedValue(null);
    expect((await bayar({ jumlah_bulan: 1 })).status).toBe(404);
    const res = await request(app)
      .post('/api/v1/transaksi/PG-2611-0001/pembayaran')
      .set('Authorization', token('pengurus'))
      .send({ jumlah_bulan: 1 });
    expect(res.status).toBe(400);
  });

  it.each(['anggota', 'pemilik'])('peran %s → 403', async (peran) => {
    expect((await bayar({ jumlah_bulan: 1 }, peran)).status).toBe(403);
  });

  it('tanpa token → 401', async () => {
    const res = await request(app).post(`/api/v1/transaksi/${KODE}/pembayaran`).send({});
    expect(res.status).toBe(401);
  });
});

describe('GET /transaksi/:kode', () => {
  const lihat = () =>
    request(app).get(`/api/v1/transaksi/${KODE}`).set('Authorization', token('pengurus'));
  const pembayaran = (ubah) => ({
    kode_kuitansi: 'KW-261209-001',
    tanggal_bayar: new Date('2026-12-09T02:00:00Z'),
    bulan_dari: 1,
    bulan_sampai: 1,
    nominal: 70_000n,
    metode: 'tunai',
    status: 'valid',
    alasan_batal: null,
    pencatat: { username: 'pengurus01' },
    ...ubah,
  });
  const detail = (ubah = {}) => ({
    ...transaksi(),
    kode: KODE,
    nama_barang_snap: 'Laptop Asus',
    deskripsi: 'Mulus',
    lokasi_barang: 'Rak A-03',
    bunga_per_bulan: 70_000n,
    tanggal_tebus: null,
    jenis_barang: { nama: 'Laptop' },
    anggota: { kode_anggota: 'AG-2611-0001', nama_sesuai_ktp: 'Budi Contoh' },
    jumlah: 1,
    persen_snap: 80,
    nilai_acuan_snap: 5_000_000n,
    estimasi_taksiran: 5_000_000n,
    pinjaman_diminta: 4_000_000n,
    pengajuan: { kode: 'PG-2611-0001' },
    pembuat: { username: 'pengurus01' },
    pembayaran_bunga: [],
    ...ubah,
  });

  it('riwayat: batal tetap tampil tapi tidak dihitung; tunggakan dari jatuh tempo yang lewat', async () => {
    vi.setSystemTime(new Date('2027-02-15T02:00:00Z')); // lewat 10 Jan & 10 Feb
    db.transaksiGadai.findUnique.mockResolvedValue(
      detail({
        jatuh_tempo: new Date('2027-01-10T00:00:00Z'),
        pembayaran_bunga: [
          pembayaran({
            kode_kuitansi: 'KW-261215-001',
            status: 'batal',
            bulan_dari: 2,
            bulan_sampai: 2,
            alasan_batal: 'Salah input',
          }),
          pembayaran(),
        ],
      }),
    );
    const res = await lihat();
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      kode: KODE,
      tanggal_gadai: '2026-11-10',
      jatuh_tempo: '2027-01-10',
      pinjaman: 3_500_000,
      anggota: { kode_anggota: 'AG-2611-0001', nama: 'Budi Contoh' },
      ringkasan: { bulan_terbayar: 1, total_bunga_terbayar: 70_000, bulan_tertunggak: 2 },
      estimasi_taksiran: 5_000_000,
      pinjaman_diminta: 4_000_000,
      kode_pengajuan: 'PG-2611-0001',
      dibuat_oleh: 'pengurus01',
    });
    expect(res.body.data.sisa_tagihan).toBeGreaterThan(3_500_000);
    expect(res.body.data.pembayaran).toHaveLength(2);
    expect(res.body.data.pembayaran[0]).toMatchObject({
      status: 'batal',
      alasan_batal: 'Salah input',
    });
    expect(res.body.data.pembayaran[1]).toMatchObject({
      kuitansi: 'KW-261209-001',
      tanggal_bayar: '2026-12-09T09:00:00+07:00',
      dicatat_oleh: 'pengurus01',
    });
  });

  it('tepat di hari jatuh tempo belum terhitung menunggak', async () => {
    vi.setSystemTime(new Date('2026-12-10T05:00:00Z'));
    db.transaksiGadai.findUnique.mockResolvedValue(detail());
    expect((await lihat()).body.data.ringkasan.bulan_tertunggak).toBe(0);
  });

  it('kode tidak ada → 404', async () => {
    db.transaksiGadai.findUnique.mockResolvedValue(null);
    expect((await lihat()).status).toBe(404);
  });

  it('pemilik boleh baca, tanpa kode verifikasi & bukti transfer', async () => {
    db.transaksiGadai.findUnique.mockResolvedValue(detail({ kode_verifikasi: 'A1B2C3' }));
    const res = await request(app)
      .get(`/api/v1/transaksi/${KODE}`)
      .set('Authorization', token('pemilik'));
    expect(res.status).toBe(200);
    expect(res.body.data.kode).toBe(KODE);
    expect(res.body.data).not.toHaveProperty('kode_verifikasi');
    expect(res.body.data).not.toHaveProperty('bukti_menunggu');
  });
});

describe('kode kuitansi & waktu bayar', () => {
  it('urut per hari WIB, mulai 001', () => {
    const awalan = awalanKuitansi(new Date('2026-12-08T18:00:00Z')); // 9 Des 01.00 WIB
    expect(awalan).toBe('KW-261209-');
    expect(kuitansiBerikutnya(awalan, null)).toBe('KW-261209-001');
    expect(kuitansiBerikutnya(awalan, 'KW-261209-009')).toBe('KW-261209-010');
  });

  it('tanpa tanggal atau tanggal hari ini → saat ini', () => {
    const kini = new Date('2026-12-09T02:00:00Z');
    expect(waktuBayar(undefined, kini)).toBe(kini);
    expect(waktuBayar('2026-12-09', kini)).toBe(kini);
  });
});

describe('Penebusan (FR-15, BR-05)', () => {
  const tagihan = (q = '', peran = 'pengurus') =>
    request(app).get(`/api/v1/transaksi/${KODE}/tagihan${q}`).set('Authorization', token(peran));
  const SERAH = { identitas: true, barang: true, kondisi: true };
  const tebus = (body = {}, peran = 'pengurus') =>
    request(app)
      .post(`/api/v1/transaksi/${KODE}/tebus`)
      .set('Authorization', token(peran))
      .send({ nominal: 3_570_000, serah_terima: SERAH, ...body });
  beforeEach(() => {
    db.transaksiGadai.findUnique.mockResolvedValue(transaksi({ kode_verifikasi: 'K7P2QA' }));
  });

  it('tebus di bulan pertama = Rp3.570.000; tersimpan di bunga_tebus tanpa baris pembayaran', async () => {
    const res = await tebus({ uang_diterima: 3_600_000 });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      kuitansi: 'KW-261209-001',
      kembalian: 30_000,
      kode: KODE,
      status: 'ditebus',
      kode_verifikasi: 'K7P2QA',
      pokok: 3_500_000,
      bulan_belum_dibayar: 1,
      bunga: 70_000,
      biaya_tebus: 3_570_000,
      tanggal_tebus: '2026-12-09T09:00:00+07:00',
    });
    const arg = db.transaksiGadai.updateMany.mock.calls[0][0];
    expect(arg.where).toEqual({
      id: 99,
      status: 'gadai_aktif',
      jatuh_tempo: new Date('2026-12-10T00:00:00Z'),
      pinjaman_disetujui: 3_500_000n,
    });
    expect(arg.data).toMatchObject({
      status: 'ditebus',
      metode_tebus: 'tunai',
      pokok_tebus: 3_500_000n,
      bunga_tebus: 70_000n,
    });
    expect(db.pembayaranBunga.create).not.toHaveBeenCalled();
    // Nomor KW dikunci lintas tabel bayar & tebus (sp_getapplock) supaya tidak kembar.
    expect(db.$executeRaw.mock.calls[0][0].join('')).toContain('sp_getapplock');
    expect(db.penebusan.create.mock.calls[0][0].data).toMatchObject({
      transaksi_id: 99,
      kode_kuitansi: 'KW-261209-001',
      pokok: 3_500_000n,
      bunga: 70_000n,
      metode: 'tunai',
      status: 'valid',
      dicatat_oleh: 7,
    });
    const kolom = kolomModel('Penebusan');
    const data = db.penebusan.create.mock.calls[0][0].data;
    expect(Object.keys(data).filter((k) => !kolom.includes(k))).toEqual([]);
    expect(db.jejakAudit.create.mock.calls[0][0].data).toMatchObject({
      entitas: 'Penebusan',
      entitas_id: 5,
      aksi: 'simpan',
    });
  });

  it('nominal tebus beda dengan hitungan server → 409; uang kurang → 400', async () => {
    const beda = await tebus({ nominal: 3_500_000 });
    expect(beda.status).toBe(409);
    expect(beda.body.error.message).toMatch(/Rp3\.570\.000/);
    const kurang = await tebus({ uang_diterima: 3_000_000 });
    expect(kurang.status).toBe(400);
    expect(db.transaksiGadai.updateMany).not.toHaveBeenCalled();
  });

  it('0 bulan tertunggak (sudah bayar di muka) → hanya pokok', async () => {
    db.pembayaranBunga.aggregate.mockResolvedValue({ _max: { bulan_sampai: 3 } });
    const res = await tagihan();
    expect(res.body.data).toMatchObject({
      bulan_terbayar: 3,
      bulan_belum_dibayar: 0,
      bunga: 0,
      biaya_tebus: 3_500_000,
    });
  });

  it('4 bulan belum dibayar → pokok + 4 × Rp70.000', async () => {
    vi.setSystemTime(new Date('2027-03-09T02:00:00Z'));
    const res = await tagihan();
    expect(res.body.data).toMatchObject({
      bulan_belum_dibayar: 4,
      bunga: 280_000,
      biaya_tebus: 3_780_000,
    });
  });

  it('pratinjau bayar bunga dari server: nominal & jatuh tempo baru per jumlah bulan', async () => {
    // Gadai 10 Nov, belum bayar: bulan 1 → jatuh tempo 10 Jan; bulan 1–2 → 10 Feb.
    expect((await tagihan()).body.data.bayar_bunga).toEqual({
      jumlah_bulan: 1,
      bulan_dari: 1,
      bulan_sampai: 1,
      nominal: 70_000,
      jatuh_tempo_baru: '2027-01-10',
    });
    expect((await tagihan('?jumlah_bulan=2')).body.data.bayar_bunga).toMatchObject({
      bulan_sampai: 2,
      nominal: 140_000,
      jatuh_tempo_baru: '2027-02-10',
    });
    expect((await tagihan('?jumlah_bulan=13')).status).toBe(400);
  });

  it('tepat di hari jatuh tempo masih bulan itu; sehari setelahnya bulan berikutnya ikut', async () => {
    vi.setSystemTime(new Date('2026-12-15T02:00:00Z'));
    expect((await tagihan('?tanggal=2026-12-10')).body.data).toMatchObject({
      tanggal: '2026-12-10',
      biaya_tebus: 3_570_000,
    });
    expect((await tagihan('?tanggal=2026-12-11')).body.data.biaya_tebus).toBe(3_640_000);
  });

  it('tebus bertanggal sama dengan tanggal gadai tidak lebih awal dari jam gadai (CHECK DB)', async () => {
    const res = await tebus({ tanggal_tebus: '2026-11-10' }); // bulan berjalan 1 → Rp3.570.000
    expect(res.status).toBe(200);
    expect(db.transaksiGadai.updateMany.mock.calls[0][0].data.tanggal_tebus).toEqual(
      new Date('2026-11-10T03:00:00Z'),
    );
  });

  it('sudah Ditebus → 409 untuk tagihan dan tebus', async () => {
    db.transaksiGadai.findUnique.mockResolvedValue(transaksi({ status: 'ditebus' }));
    expect((await tagihan()).status).toBe(409);
    const res = await tebus();
    expect(res.status).toBe(409);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('ditebus/dibayar bersamaan (jatuh tempo berubah) → 409', async () => {
    db.transaksiGadai.updateMany.mockResolvedValue({ count: 0 });
    expect((await tebus()).status).toBe(409);
  });

  it('masih ada bukti transfer Menunggu → 409, tidak ditebus', async () => {
    db.buktiPembayaran.findFirst.mockResolvedValue({ kode: 'BP-2612-0001' });
    const res = await tebus();
    expect(res.status).toBe(409);
    expect(res.body.error.message).toContain('BP-2612-0001');
    expect(db.transaksiGadai.updateMany).not.toHaveBeenCalled();
  });

  it.each([
    [{ tanggal_tebus: '2026-11-09' }, 'tanggal_tebus'],
    [{ tanggal_tebus: '2026-12-10' }, 'tanggal_tebus'],
    [{ tanggal_tebus: '9/12/2026' }, 'tanggal_tebus'],
    [{ serah_terima: { identitas: true, barang: true } }, 'serah_terima.kondisi'],
    [{ serah_terima: { identitas: true, barang: false, kondisi: true } }, 'serah_terima.barang'],
    [{ nominal: undefined }, 'nominal'],
  ])('body %j → 400 di %s', async (body, field) => {
    const res = await tebus(body);
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.field)).toContain(field);
  });

  it('anggota → 403; kode tidak ada → 404', async () => {
    expect((await tebus({}, 'anggota')).status).toBe(403);
    expect((await tagihan('', 'pemilik')).status).toBe(403);
    db.transaksiGadai.findUnique.mockResolvedValue(null);
    expect((await tebus()).status).toBe(404);
  });

  it('detail transaksi Ditebus memuat rincian tebus untuk kuitansi', async () => {
    db.transaksiGadai.findUnique.mockResolvedValue({
      ...transaksi({ status: 'ditebus', kode_verifikasi: 'K7P2QA' }),
      kode: KODE,
      nama_barang_snap: 'Laptop Asus',
      deskripsi: 'Mulus',
      lokasi_barang: 'Rak A-03',
      bunga_per_bulan: 70_000n,
      tanggal_tebus: new Date('2026-12-09T02:00:00Z'),
      metode_tebus: 'tunai',
      pokok_tebus: 3_500_000n,
      bunga_tebus: 70_000n,
      jenis_barang: { nama: 'Laptop' },
      anggota: { kode_anggota: 'AG-2611-0001', nama_sesuai_ktp: 'Budi Contoh' },
      pembayaran_bunga: [],
    });
    const res = await request(app)
      .get(`/api/v1/transaksi/${KODE}`)
      .set('Authorization', token('pengurus'));
    expect(res.body.data).toMatchObject({
      status: 'ditebus',
      kode_verifikasi: 'K7P2QA',
      tebus: {
        tanggal_tebus: '2026-12-09T09:00:00+07:00',
        metode: 'tunai',
        pokok: 3_500_000,
        bunga: 70_000,
        biaya_tebus: 3_570_000,
      },
    });
  });
});
