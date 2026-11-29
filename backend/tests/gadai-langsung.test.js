/** Tes gadai langsung di kantor tanpa pengajuan online (FR-06, BR-08, BR-13). Prisma tiruan. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  anggota: { findUnique: vi.fn() },
  pengajuanGadai: { count: vi.fn(), findFirst: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
  transaksiGadai: { findFirst: vi.fn(), create: vi.fn() },
  jejakAudit: { create: vi.fn() },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
}));
const katalog = vi.hoisted(() => ({ acuanBarang: vi.fn(), bacaParameter: vi.fn() }));
const kirimNotifikasi = vi.hoisted(() => vi.fn());
const tandaiKedaluwarsa = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));
const pemicu = vi.hoisted(() => ({ perbaruiPrediksi: vi.fn() }));
vi.mock('../src/modules/prediksi/prediksi.service.js', async (asli) => ({
  ...(await asli()),
  perbaruiPrediksi: pemicu.perbaruiPrediksi, // FR-19: prediksi diperbarui setelah kejadian
}));
vi.mock('../src/modules/katalog/katalog.service.js', async (asli) => ({
  ...(await asli()),
  ...katalog,
}));
vi.mock('../src/modules/notifikasi/notifikasi.service.js', async (asli) => ({
  ...(await asli()),
  kirimNotifikasi,
}));
vi.mock('../src/modules/pengajuan/pengajuan.kedaluwarsa.js', () => ({ tandaiKedaluwarsa }));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');

const app = createApp();
const token = (peran) =>
  `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const kirim = (body, peran = 'pengurus') =>
  request(app).post('/api/v1/transaksi').set('Authorization', token(peran)).send(body);

const PARAM = {
  bunga_persen: 2,
  faktor_grade_a: 1,
  faktor_grade_b: 0.85,
  maks_pengajuan_aktif: 3,
};
const acuan = {
  jenis: { id: 1, nama: 'Laptop', pakai_tahun: true },
  persen: 80,
  nama_barang: 'Laptop Asus VivoBook 14',
  nilai_acuan_model_id: 5,
  nilai_acuan: 5_500_000,
  sumber_acuan: 'tepat',
  taksiran: 5_500_000,
  pinjaman_maks: 4_400_000,
  pinjaman_min: 3_960_000,
  estimasi_bunga: 88_000,
};
const isian = {
  kode_anggota: 'ag-0001',
  jenis_barang_id: 1,
  merek_id: 2,
  model_id: 3,
  tahun_barang: 2024,
  jumlah: 1,
  deskripsi: 'Laptop mulus, charger lengkap',
  pinjaman_disetujui: 3_500_000,
  lokasi_barang: 'Rak A1',
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-10T03:00:00Z')); // 10 Nov 10.00 WIB
  db.$transaction.mockImplementation((fn) => fn(db));
  db.anggota.findUnique.mockResolvedValue({
    id: 40,
    status_akun: 'aktif',
    kode_anggota: 'AG-0001',
    nama_sesuai_ktp: 'Budi Contoh',
  });
  db.pengajuanGadai.count.mockResolvedValue(0);
  db.pengajuanGadai.findFirst.mockResolvedValue(null);
  db.pengajuanGadai.create.mockResolvedValue({ id: 77 });
  db.pengajuanGadai.updateMany.mockResolvedValue({ count: 1 });
  db.transaksiGadai.findFirst.mockResolvedValue(null);
  db.transaksiGadai.create.mockImplementation(({ data }) =>
    Promise.resolve({ id: 99, kode: data.kode, kode_verifikasi: 'K7P2QA' }),
  );
  db.jejakAudit.create.mockResolvedValue({});
  katalog.acuanBarang.mockResolvedValue(acuan);
  katalog.bacaParameter.mockImplementation((kunci) =>
    Promise.resolve(Object.fromEntries(kunci.map((k) => [k, PARAM[k]]))),
  );
});
afterEach(() => vi.useRealTimers());

describe('POST /transaksi (gadai langsung)', () => {
  it('pengajuan Diterima di balik layar → Selesai + GD aktif, bunga 2%, jatuh tempo +1 bulan', async () => {
    const res = await kirim(isian);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      pengajuan: { kode: 'PG-2611-0001', status: 'selesai' },
      transaksi: {
        kode: 'GD-2611-0001',
        status: 'gadai_aktif',
        kode_verifikasi: 'K7P2QA',
        nama_barang: 'Laptop Asus VivoBook 14',
        pinjaman_disetujui: 3_500_000,
        bunga_per_bulan: 70_000,
        tanggal_gadai: '2026-11-10',
        jatuh_tempo: '2026-12-10',
        di_atas_maks: false,
        anggota: { kode_anggota: 'AG-0001', nama: 'Budi Contoh' },
      },
    });
    expect(db.anggota.findUnique.mock.calls[0][0].where).toEqual({ kode_anggota: 'AG-0001' });
    expect(db.pengajuanGadai.create.mock.calls[0][0].data).toMatchObject({
      kode: 'PG-2611-0001',
      anggota_id: 40,
      status: 'diterima',
      nilai_acuan_snap: 5_500_000n,
      pinjaman_maks: 4_400_000n,
      pinjaman_diminta: 3_500_000n,
      sumber_data: 'asli',
    });
    expect(db.pengajuanGadai.updateMany.mock.calls[0][0]).toMatchObject({
      where: { kode: 'PG-2611-0001', status: 'diterima' },
      data: { status: 'selesai', ditinjau_oleh: 7 },
    });
    expect(db.transaksiGadai.create.mock.calls[0][0].data).toMatchObject({
      pengajuan_id: 77,
      anggota_id: 40,
      pinjaman_disetujui: 3_500_000n,
      bunga_per_bulan: 70_000n,
      jatuh_tempo: new Date('2026-12-10T00:00:00Z'),
      lokasi_barang: 'Rak A1',
      grade_kondisi: 'A',
      dibuat_oleh: 7,
    });
    expect(tandaiKedaluwarsa).toHaveBeenCalledWith({ anggota_id: 40 });
    expect(kirimNotifikasi).toHaveBeenCalledWith('gadai_aktif', 'GD-2611-0001');
    expect(db.jejakAudit.create).not.toHaveBeenCalled();
    expect(pemicu.perbaruiPrediksi).toHaveBeenCalledWith(99);
  });

  it('BR-13: anggota sudah 3 pengajuan aktif → 409, tidak ada yang dibuat', async () => {
    db.pengajuanGadai.count.mockResolvedValue(3);
    const res = await kirim(isian);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/maksimal 3/);
    expect(db.pengajuanGadai.count.mock.calls[0][0].where).toEqual({
      anggota_id: 40,
      status: { in: ['diajukan', 'diterima'] },
    });
    expect(db.$queryRaw.mock.calls[0][0].join('?')).toMatch(/Anggota WITH \(UPDLOCK, ROWLOCK\)/);
    expect(db.pengajuanGadai.create).not.toHaveBeenCalled();
    expect(db.transaksiGadai.create).not.toHaveBeenCalled();
    expect(pemicu.perbaruiPrediksi).not.toHaveBeenCalled();
  });

  it('BR-08: di atas maks tanpa konfirmasi → 400; dengan konfirmasi → 201 + jejak audit', async () => {
    const atas = { ...isian, pinjaman_disetujui: 4_600_000 };
    const res = await kirim(atas);
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('konfirmasi_di_atas_maks');
    expect(db.pengajuanGadai.create).not.toHaveBeenCalled();

    const ok = await kirim({ ...atas, konfirmasi_di_atas_maks: true });
    expect(ok.status).toBe(201);
    expect(ok.body.transaksi.di_atas_maks).toBe(true);
    // CHECK DB: pengajuan diminta ≤ maks; transaksi disetujui ≤ diminta.
    expect(db.pengajuanGadai.create.mock.calls[0][0].data.pinjaman_diminta).toBe(4_400_000n);
    expect(db.transaksiGadai.create.mock.calls[0][0].data).toMatchObject({
      pinjaman_diminta: 4_600_000n,
      pinjaman_disetujui: 4_600_000n,
    });
    expect(db.jejakAudit.create.mock.calls[0][0].data).toMatchObject({
      aksi: 'pinjaman_di_atas_maks',
      entitas_id: 99,
    });
  });

  it('grade B → pinjaman disarankan 85% dari taksiran × persen', async () => {
    const res = await kirim({ ...isian, grade_kondisi: 'B' });
    expect(res.body.transaksi).toMatchObject({
      grade_kondisi: 'B',
      pinjaman_disarankan: 3_740_000,
    });
  });

  it('anggota tidak ada → 404; belum aktif → 403', async () => {
    db.anggota.findUnique.mockResolvedValueOnce(null);
    expect((await kirim(isian)).status).toBe(404);
    db.anggota.findUnique.mockResolvedValueOnce({ id: 40, status_akun: 'menunggu' });
    expect((await kirim(isian)).status).toBe(403);
    expect(db.pengajuanGadai.create).not.toHaveBeenCalled();
  });

  it('merek bukan dari jenis yang dipilih → 400 di merek_id', async () => {
    const res = await kirim({ ...isian, jenis_barang_id: 2 });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('merek_id');
  });

  it.each([
    [{ ...isian, lokasi_barang: undefined }, 'lokasi_barang'],
    [{ ...isian, pinjaman_disetujui: 0 }, 'pinjaman_disetujui'],
    [{ ...isian, kode_anggota: undefined }, 'kode_anggota'],
    [{ ...isian, deskripsi: 'pendek' }, 'deskripsi'],
    [{ ...isian, setuju: true }, 'setuju'],
  ])('body %j → 400 di %s', async (body, field) => {
    const res = await kirim(body);
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.field)).toContain(field);
  });

  it('pinjaman terlalu kecil sampai bunga Rp0 → 400, bukan 500', async () => {
    const res = await kirim({ ...isian, pinjaman_disetujui: 24 });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0]).toMatchObject({
      field: 'pinjaman_disetujui',
      message: expect.stringMatching(/bunga per bulan menjadi Rp0/),
    });
    expect(db.pengajuanGadai.create).not.toHaveBeenCalled();
  });

  it('anggota & pemilik → 403', async () => {
    expect((await kirim(isian, 'anggota')).status).toBe(403);
    expect((await kirim(isian, 'pemilik')).status).toBe(403);
  });
});
