/** Tes pembayaran bunga + riwayat transaksi (FR-13, FR-14, BR-02, BR-03). Prisma tiruan. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  transaksiGadai: { findUnique: vi.fn(), updateMany: vi.fn() },
  pembayaranBunga: { aggregate: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));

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
  status: 'gadai_aktif',
  tanggal_gadai: new Date('2026-11-10T03:00:00Z'),
  jatuh_tempo: new Date('2026-12-10T00:00:00Z'),
  pinjaman_disetujui: 3_500_000n,
  bunga_persen: 2,
  ...ubah,
});
const bayar = (body, peran = 'pengurus') =>
  request(app)
    .post(`/api/v1/transaksi/${KODE}/pembayaran`)
    .set('Authorization', token(peran))
    .send(body);

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-09T02:00:00Z')); // 9 Des 09.00 WIB
  db.$transaction.mockImplementation((fn) => fn(db));
  db.transaksiGadai.findUnique.mockResolvedValue(transaksi());
  db.transaksiGadai.updateMany.mockResolvedValue({ count: 1 });
  db.pembayaranBunga.aggregate.mockResolvedValue({ _max: { bulan_sampai: null } });
  db.pembayaranBunga.findFirst.mockResolvedValue(null);
  db.pembayaranBunga.create.mockResolvedValue({});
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
    expect(db.transaksiGadai.updateMany.mock.calls[0][0]).toEqual({
      where: { id: 99, status: 'gadai_aktif', jatuh_tempo: new Date('2026-12-10T00:00:00Z') },
      data: { jatuh_tempo: new Date('2027-01-10T00:00:00Z') },
    });
  });

  it('bayar di muka 3 bulan melanjutkan bulan terbayar sebelumnya', async () => {
    db.pembayaranBunga.aggregate.mockResolvedValue({ _max: { bulan_sampai: 2 } });
    db.pembayaranBunga.findFirst.mockResolvedValue({ kode_kuitansi: 'KW-261209-004' });
    const res = await bayar({ jumlah_bulan: 3, metode: 'transfer' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      kuitansi: 'KW-261209-005',
      nominal: 210_000,
      bulan_dari: 3,
      bulan_sampai: 5,
      metode: 'transfer',
      jatuh_tempo: '2027-05-10', // terbayar 5 bulan → gadai + 6 bulan
    });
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
  });

  it('dicatat bersamaan (jatuh tempo sudah berubah) → 409 tanpa membuat pembayaran', async () => {
    db.transaksiGadai.updateMany.mockResolvedValue({ count: 0 });
    const res = await bayar({ jumlah_bulan: 1 });
    expect(res.status).toBe(409);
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
    [{ jumlah_bulan: 1, metode: 'qris' }, 'metode'],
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
    });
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

  it('kode tidak ada → 404; pemilik → 403', async () => {
    db.transaksiGadai.findUnique.mockResolvedValue(null);
    expect((await lihat()).status).toBe(404);
    const res = await request(app)
      .get(`/api/v1/transaksi/${KODE}`)
      .set('Authorization', token('pemilik'));
    expect(res.status).toBe(403);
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
