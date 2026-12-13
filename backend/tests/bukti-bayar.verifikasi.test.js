/** Tes verifikasi bukti transfer (FR-48, BR-23, BR-25): konfirmasi mutasi, bukti duplikat, audit. Prisma tiruan. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  buktiPembayaran: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    updateMany: vi.fn(),
  },
  penebusan: { findFirst: vi.fn(), create: vi.fn() },
  jejakAudit: { create: vi.fn() },
  transaksiGadai: { updateMany: vi.fn() },
  pembayaranBunga: { aggregate: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
  notifikasi: { create: vi.fn() },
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

const app = createApp();
const token = (peran) =>
  `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`;

// Digadai 10 Nov 2026 10.00 WIB, pinjaman Rp3.500.000, bunga 2%; anggota berakun id 40.
const transaksi = (ubah = {}) => ({
  id: 99,
  kode: 'GD-2611-0005',
  status: 'gadai_aktif',
  tanggal_gadai: new Date('2026-11-10T03:00:00Z'),
  jatuh_tempo: new Date('2026-12-10T00:00:00Z'),
  pinjaman_disetujui: 3_500_000n,
  bunga_persen: 2,
  kode_verifikasi: 'K7P2QA',
  anggota: { pengguna_id: 40 },
  ...ubah,
});
const bukti = (ubah = {}) => ({
  id: 5,
  kode: 'BP-2612-0001',
  jenis: 'bunga',
  status: 'menunggu',
  jumlah_bulan: 1,
  bulan_dari: 1,
  bulan_sampai: 1,
  nominal_tagihan_snap: 70_000n,
  nominal_transfer: 70_000n,
  tanggal_transfer: new Date('2026-12-08T00:00:00Z'),
  catatan: null,
  berkas_id: 12,
  berkas: { sha256: 'a'.repeat(64) },
  nama_pengirim: 'BUDI CONTOH',
  no_referensi: '2611030941',
  dibuat_pada: new Date('2026-12-08T05:00:00Z'),
  rekening_tujuan: {
    nama_bank: 'Bank Contoh',
    nomor_rekening: '1234567890',
    atas_nama: 'KSP Cempaka',
  },
  transaksi: transaksi(),
  ...ubah,
});
// Terima selalu disertai konfirmasi mutasi (wajib) kecuali tes yang sengaja menghilangkannya.
const MUTASI = { mutasi_dikonfirmasi: true, jam_mutasi: '09:41' };
const verifikasi = (body, peran = 'pengurus', id = 5) =>
  request(app)
    .patch(`/api/v1/bukti-bayar/${id}`)
    .set('Authorization', token(peran))
    .send(
      body.aksi === 'terima' && !('mutasi_dikonfirmasi' in body) && !body.alasan
        ? { ...body, ...MUTASI }
        : body,
    );

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-09T02:00:00Z')); // 9 Des 09.00 WIB
  db.$transaction.mockImplementation((fn) => fn(db));
  db.buktiPembayaran.findUnique.mockResolvedValue(bukti());
  db.buktiPembayaran.updateMany.mockResolvedValue({ count: 1 });
  db.transaksiGadai.updateMany.mockResolvedValue({ count: 1 });
  db.pembayaranBunga.aggregate.mockResolvedValue({ _max: { bulan_sampai: null } });
  db.pembayaranBunga.findFirst.mockResolvedValue(null);
  db.pembayaranBunga.create.mockResolvedValue({ id: 41 });
  db.buktiPembayaran.findFirst.mockResolvedValue(null);
  db.penebusan.findFirst.mockResolvedValue(null);
  db.penebusan.create.mockResolvedValue({ id: 3 });
  db.jejakAudit.create.mockResolvedValue({});
  db.notifikasi.create.mockResolvedValue({});
});
afterEach(() => vi.useRealTimers());

describe('PATCH /bukti-bayar/:id — terima', () => {
  it('bukti bunga: catat pembayaran transfer bertanggal transfer + kuitansi, bukti Diterima', async () => {
    const res = await verifikasi({ aksi: 'terima' });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({
      id: 5,
      status: 'diterima',
      jenis: 'bunga',
      hasil: {
        kuitansi: 'KW-261208-001',
        nominal: 70_000,
        metode: 'transfer',
        jatuh_tempo: '2027-01-10',
        tanggal_bayar: '2026-12-08T00:00:00+07:00',
      },
    });
    expect(db.buktiPembayaran.updateMany.mock.calls[0][0]).toMatchObject({
      where: { id: 5, status: 'menunggu' },
      data: {
        status: 'diterima',
        diverifikasi_oleh: 7,
        mutasi_dikonfirmasi: true,
        jam_mutasi: '09:41',
      },
    });
    const audit = db.jejakAudit.create.mock.calls.map((c) => c[0].data);
    expect(audit.map((a) => [a.entitas, a.aksi])).toEqual([
      ['PembayaranBunga', 'simpan'],
      ['BuktiPembayaran', 'verifikasi'],
    ]);
    expect(db.pembayaranBunga.create.mock.calls[0][0].data).toMatchObject({
      bukti_id: 5,
      metode: 'transfer',
      status: 'valid',
      nominal: 70_000n,
      tanggal_bayar: new Date('2026-12-07T17:00:00Z'),
    });
    expect(db.notifikasi.create.mock.calls[0][0].data).toMatchObject({
      tautan: '/anggota/gadai/GD-2611-0005',
      pengguna_id: 40,
      judul: 'Bukti transfer diterima',
    });
    expect(pemicu.perbaruiPrediksi).toHaveBeenCalledWith(99);
  });

  it('bukti tebus: transaksi Ditebus via transfer tanpa baris pembayaran', async () => {
    db.buktiPembayaran.findUnique.mockResolvedValue(
      bukti({
        jenis: 'tebus',
        jumlah_bulan: null,
        bulan_dari: null,
        bulan_sampai: null,
        nominal_tagihan_snap: 3_570_000n,
        nominal_transfer: 3_570_000n,
      }),
    );
    const res = await verifikasi({ aksi: 'terima' });
    expect(res.status).toBe(200);
    expect(res.body.data.hasil).toMatchObject({
      status: 'ditebus',
      biaya_tebus: 3_570_000,
      metode: 'transfer',
    });
    expect(db.transaksiGadai.updateMany.mock.calls[0][0].data).toMatchObject({
      status: 'ditebus',
      metode_tebus: 'transfer',
      bunga_tebus: 70_000n,
    });
    expect(db.pembayaranBunga.create).not.toHaveBeenCalled();
    expect(db.penebusan.create.mock.calls[0][0].data).toMatchObject({
      bukti_id: 5,
      metode: 'transfer',
    });
    expect(pemicu.perbaruiPrediksi).not.toHaveBeenCalled();
  });

  it('tanpa konfirmasi mutasi atau jam mutasi → 400, tidak ada yang disimpan', async () => {
    for (const body of [
      { aksi: 'terima', mutasi_dikonfirmasi: false, jam_mutasi: '09:41' },
      { aksi: 'terima', mutasi_dikonfirmasi: true },
      { aksi: 'terima', mutasi_dikonfirmasi: true, jam_mutasi: '25:00' },
    ]) {
      expect((await verifikasi(body)).status).toBe(400);
    }
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('bukti duplikat (gambar sama / nominal+tanggal+no. ref sudah dipakai) → 409 arahkan ke tolak', async () => {
    db.buktiPembayaran.findFirst.mockResolvedValue({ kode: 'BP-2611-0009' });
    const res = await verifikasi({ aksi: 'terima' });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/BP-2611-0009.*Tolak bukti ini/);
    expect(db.buktiPembayaran.findFirst.mock.calls[0][0].where).toEqual({
      id: { not: 5 },
      status: { in: ['menunggu', 'diterima'] },
      OR: [
        { berkas: { sha256: 'a'.repeat(64) } },
        {
          nominal_transfer: 70_000n,
          tanggal_transfer: new Date('2026-12-08T00:00:00Z'),
          no_referensi: '2611030941',
        },
      ],
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('BR-23: nominal transfer beda dengan tagihan → 409, tidak ada yang disimpan', async () => {
    db.buktiPembayaran.findUnique.mockResolvedValue(bukti({ nominal_transfer: 65_000n }));
    const res = await verifikasi({ aksi: 'terima' });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/Tolak bukti ini/);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('bulan bukti sudah dibayar tunai duluan → 409 arahkan ke tolak', async () => {
    db.pembayaranBunga.aggregate.mockResolvedValue({ _max: { bulan_sampai: 1 } });
    const res = await verifikasi({ aksi: 'terima' });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/Tagihan transaksi sudah berubah/);
    expect(db.pembayaranBunga.create).not.toHaveBeenCalled();
  });

  it('biaya tebus sekarang beda dengan snapshot bukti → 409', async () => {
    db.buktiPembayaran.findUnique.mockResolvedValue(
      bukti({ jenis: 'tebus', nominal_tagihan_snap: 3_640_000n, nominal_transfer: 3_640_000n }),
    );
    const res = await verifikasi({ aksi: 'terima' });
    expect(res.status).toBe(409);
    expect(db.transaksiGadai.updateMany).not.toHaveBeenCalled();
  });

  it('transaksi sudah Ditebus → 409', async () => {
    db.buktiPembayaran.findUnique.mockResolvedValue(
      bukti({ transaksi: transaksi({ status: 'ditebus' }) }),
    );
    expect((await verifikasi({ aksi: 'terima' })).status).toBe(409);
  });

  it('terima dua kali: bukti sudah Diterima → 409; diproses bersamaan → 409', async () => {
    db.buktiPembayaran.findUnique.mockResolvedValue(bukti({ status: 'diterima' }));
    expect((await verifikasi({ aksi: 'terima' })).status).toBe(409);
    db.buktiPembayaran.findUnique.mockResolvedValue(bukti());
    db.buktiPembayaran.updateMany.mockResolvedValue({ count: 0 });
    const res = await verifikasi({ aksi: 'terima' });
    expect(res.status).toBe(409);
    expect(db.pembayaranBunga.create).not.toHaveBeenCalled();
  });

  it('anggota tanpa akun: tidak membuat notifikasi', async () => {
    db.buktiPembayaran.findUnique.mockResolvedValue(
      bukti({ transaksi: transaksi({ anggota: { pengguna_id: null } }) }),
    );
    expect((await verifikasi({ aksi: 'terima' })).status).toBe(200);
    expect(db.notifikasi.create).not.toHaveBeenCalled();
  });
});

describe('PATCH /bukti-bayar/:id — tolak & validasi', () => {
  it('tolak beralasan → Ditolak + notifikasi, transaksi tidak berubah', async () => {
    const res = await verifikasi({ aksi: 'tolak', alasan: 'Foto bukti buram' });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      id: 5,
      kode: 'BP-2612-0001',
      status: 'ditolak',
      alasan_tolak: 'Foto bukti buram',
    });
    expect(db.buktiPembayaran.updateMany.mock.calls[0][0].data).toMatchObject({
      status: 'ditolak',
      alasan_tolak: 'Foto bukti buram',
    });
    expect(db.notifikasi.create.mock.calls[0][0].data.pesan).toMatch(/Foto bukti buram/);
    expect(db.transaksiGadai.updateMany).not.toHaveBeenCalled();
    expect(pemicu.perbaruiPrediksi).not.toHaveBeenCalled();
    expect(db.jejakAudit.create.mock.calls[0][0].data).toMatchObject({
      entitas: 'BuktiPembayaran',
      entitas_id: 5,
      aksi: 'tolak',
      pelaku_id: 7,
    });
  });

  it.each([
    [{ aksi: 'tolak' }, 'alasan'],
    [{ aksi: 'tolak', alasan: 'bur' }, 'alasan'],
    [{ aksi: 'terima', alasan: 'tidak perlu' }, 'alasan'],
    [{ aksi: 'setuju' }, 'aksi'],
  ])('body %j → 400 di %s', async (body, field) => {
    const res = await verifikasi(body);
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.field)).toContain(field);
  });

  it('bukti tidak ada → 404; id bukan angka → 400; anggota → 403', async () => {
    db.buktiPembayaran.findUnique.mockResolvedValue(null);
    expect((await verifikasi({ aksi: 'terima' })).status).toBe(404);
    expect((await verifikasi({ aksi: 'terima' }, 'pengurus', 'abc')).status).toBe(400);
    expect((await verifikasi({ aksi: 'terima' }, 'anggota')).status).toBe(403);
  });
});

describe('GET /bukti-bayar', () => {
  it('daftar bukti Menunggu beserta transaksi, tanpa rekening pengirim', async () => {
    db.buktiPembayaran.findMany.mockResolvedValue([
      {
        ...bukti(),
        transaksi: {
          kode: 'GD-2611-0005',
          nama_barang_snap: 'Laptop Asus',
          anggota: { nama_sesuai_ktp: 'Budi Contoh', kode_anggota: 'AG-2611-0001' },
        },
      },
    ]);
    const res = await request(app)
      .get('/api/v1/bukti-bayar')
      .set('Authorization', token('pengurus'));
    expect(res.status).toBe(200);
    expect(db.buktiPembayaran.findMany.mock.calls[0][0].where).toEqual({ status: 'menunggu' });
    expect(res.body.data[0]).toMatchObject({
      kode: 'BP-2612-0001',
      cocok: true,
      tanggal_transfer: '2026-12-08',
      rekening_tujuan: { bank: 'Bank Contoh', nomor: '1234567890' },
      transaksi: { kode: 'GD-2611-0005', anggota: 'Budi Contoh' },
    });
  });

  it('selesai_hari_ini disaring di server: diterima/ditolak sejak 00.00 WIB, terbaru dulu', async () => {
    vi.useFakeTimers({ now: new Date('2026-12-12T18:30:00Z'), toFake: ['Date'] }); // 13 Des 01.30 WIB
    db.buktiPembayaran.findMany.mockResolvedValue([]);
    const res = await request(app)
      .get('/api/v1/bukti-bayar?status=selesai_hari_ini')
      .set('Authorization', token('pengurus'));
    vi.useRealTimers();
    expect(res.status).toBe(200);
    const arg = db.buktiPembayaran.findMany.mock.calls[0][0];
    expect(arg.where).toEqual({
      status: { in: ['diterima', 'ditolak'] },
      diverifikasi_pada: { gte: new Date('2026-12-12T17:00:00Z') },
    });
    expect(arg.orderBy).toEqual([{ diverifikasi_pada: 'desc' }, { id: 'desc' }]);
  });

  it('page → { data, meta } dengan skip/take & total; tanpa page tetap maks. 100', async () => {
    db.buktiPembayaran.findMany.mockResolvedValue([]);
    db.buktiPembayaran.count.mockResolvedValue(45);
    const res = await request(app)
      .get('/api/v1/bukti-bayar?status=menunggu&page=3')
      .set('Authorization', token('pengurus'));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: [],
      meta: { page: 3, limit: 20, total: 45, total_halaman: 3 },
    });
    const arg = db.buktiPembayaran.findMany.mock.calls[0][0];
    expect(arg).toMatchObject({ skip: 40, take: 20 });
    expect(arg.orderBy).toEqual([{ dibuat_pada: 'asc' }, { id: 'asc' }]);
    expect(db.buktiPembayaran.count).toHaveBeenCalledWith({ where: { status: 'menunggu' } });

    db.buktiPembayaran.findMany.mockClear();
    db.buktiPembayaran.count.mockClear();
    const lama = await request(app)
      .get('/api/v1/bukti-bayar')
      .set('Authorization', token('pengurus'));
    expect(lama.body).toEqual({ data: [] });
    expect(db.buktiPembayaran.findMany.mock.calls[0][0]).toMatchObject({ take: 100 });
    expect(db.buktiPembayaran.findMany.mock.calls[0][0].skip).toBeUndefined();
    expect(db.buktiPembayaran.count).not.toHaveBeenCalled();
  });

  it('limit di atas 100 → 400', async () => {
    const res = await request(app)
      .get('/api/v1/bukti-bayar?page=1&limit=101')
      .set('Authorization', token('pengurus'));
    expect(res.status).toBe(400);
  });

  it('status tidak dikenal → 400; pemilik → 403', async () => {
    const pengurus = await request(app)
      .get('/api/v1/bukti-bayar?status=semua')
      .set('Authorization', token('pengurus'));
    expect(pengurus.status).toBe(400);
    const pemilik = await request(app)
      .get('/api/v1/bukti-bayar')
      .set('Authorization', token('pemilik'));
    expect(pemilik.status).toBe(403);
  });
});
