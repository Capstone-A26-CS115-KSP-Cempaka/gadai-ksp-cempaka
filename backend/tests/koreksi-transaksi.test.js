/** Tes koreksi data transaksi yang salah input (FR-12, BR-02, BR-03, BR-08). Prisma tiruan. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  transaksiGadai: { findUnique: vi.fn(), updateMany: vi.fn() },
  pembayaranBunga: { findFirst: vi.fn() },
  buktiPembayaran: { findFirst: vi.fn() },
  parameterGadai: { findMany: vi.fn() },
  jejakAudit: { create: vi.fn() },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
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
const koreksi = (body, peran = 'pengurus') =>
  request(app)
    .patch('/api/v1/transaksi/GD-2611-0005')
    .set('Authorization', token(peran))
    .send(body);
const alasan = 'Salah ketik saat input';

// Gadai 10 Nov 2026 10.00 WIB, Rp3.500.000 (diminta Rp4.000.000, maks acuan Rp4.400.000).
const transaksi = (ubah = {}) => ({
  id: 99,
  kode: 'GD-2611-0005',
  status: 'gadai_aktif',
  tanggal_gadai: new Date('2026-11-10T03:00:00Z'),
  jatuh_tempo: new Date('2026-12-10T00:00:00Z'),
  pinjaman_disetujui: 3_500_000n,
  pinjaman_diminta: 4_000_000n,
  pinjaman_maks_acuan: 4_400_000n,
  bunga_persen: 2,
  bunga_per_bulan: 70_000n,
  nilai_acuan_snap: 5_500_000n,
  jumlah: 1,
  persen_snap: 80,
  deskripsi: 'Laptop mulus, charger lengkap',
  lokasi_barang: 'Rak A1',
  grade_kondisi: 'A',
  faktor_grade_snap: 1,
  pengajuan: {
    diajukan_pada: new Date('2026-11-01T03:00:00Z'),
    diterima_pada: new Date('2026-11-02T03:00:00Z'),
  },
  ...ubah,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-12T02:00:00Z'));
  db.$transaction.mockImplementation((fn) => fn(db));
  db.transaksiGadai.findUnique.mockResolvedValue(transaksi());
  db.transaksiGadai.updateMany.mockResolvedValue({ count: 1 });
  db.pembayaranBunga.findFirst.mockResolvedValue(null);
  db.buktiPembayaran.findFirst.mockResolvedValue(null);
  db.parameterGadai.findMany.mockResolvedValue([{ kunci: 'faktor_grade_b', nilai: '0.85' }]);
  db.jejakAudit.create.mockResolvedValue({});
});
afterEach(() => vi.useRealTimers());

describe('PATCH /transaksi/:kode — nilai & tanggal', () => {
  it('koreksi pinjaman → bunga dihitung ulang, jejak audit nilai lama & baru + alasan', async () => {
    const res = await koreksi({ pinjaman_disetujui: 3_200_000, alasan });
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      kode: 'GD-2611-0005',
      dikoreksi: ['pinjaman_disetujui'],
      pinjaman_disetujui: 3_200_000,
      bunga_per_bulan: 64_000,
    });
    expect(db.transaksiGadai.updateMany.mock.calls[0][0]).toEqual({
      where: {
        id: 99,
        status: 'gadai_aktif',
        jatuh_tempo: new Date('2026-12-10T00:00:00Z'),
        pinjaman_disetujui: 3_500_000n,
      },
      data: { pinjaman_disetujui: 3_200_000n, bunga_per_bulan: 64_000n },
    });
    expect(db.jejakAudit.create.mock.calls[0][0].data).toMatchObject({
      entitas: 'TransaksiGadai',
      entitas_id: 99,
      aksi: 'koreksi',
      nilai_lama: JSON.stringify({ pinjaman_disetujui: 3_500_000 }),
      pelaku_id: 7,
    });
    expect(JSON.parse(db.jejakAudit.create.mock.calls[0][0].data.nilai_baru)).toEqual({
      pinjaman_disetujui: 3_200_000,
      bunga_per_bulan: 64_000,
      alasan,
    });
    expect(pemicu.perbaruiPrediksi).toHaveBeenCalledWith(99, { hapusBelumDinilai: true });
  });

  it('koreksi tanggal gadai → jam tetap, jatuh tempo +1 bulan dari tanggal baru', async () => {
    const res = await koreksi({ tanggal_gadai: '2026-11-08', alasan });
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ tanggal_gadai: '2026-11-08', jatuh_tempo: '2026-12-08' });
    expect(db.transaksiGadai.updateMany.mock.calls[0][0].data).toEqual({
      tanggal_gadai: new Date('2026-11-08T03:00:00Z'), // tetap 10.00 WIB
      jatuh_tempo: new Date('2026-12-08T00:00:00Z'),
    });
    expect(pemicu.perbaruiPrediksi).toHaveBeenCalledWith(99, { hapusBelumDinilai: true });
  });

  it('2a: sudah ada pembayaran valid → 409 arahkan batalkan dulu, tidak ada yang disimpan', async () => {
    db.pembayaranBunga.findFirst.mockResolvedValue({ kode_kuitansi: 'KW-261210-001' });
    const res = await koreksi({ pinjaman_disetujui: 3_200_000, alasan });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/KW-261210-001.*Batalkan pembayaran dulu/);
    expect(db.pembayaranBunga.findFirst.mock.calls[0][0].where).toEqual({
      transaksi_id: 99,
      status: 'valid',
    });
    expect(db.transaksiGadai.updateMany).not.toHaveBeenCalled();
    expect(db.jejakAudit.create).not.toHaveBeenCalled();
    expect(pemicu.perbaruiPrediksi).not.toHaveBeenCalled();
  });

  it('ada bukti transfer menunggu → 409', async () => {
    db.buktiPembayaran.findFirst.mockResolvedValue({ kode: 'BP-2611-0001' });
    const res = await koreksi({ tanggal_gadai: '2026-11-08', alasan });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/BP-2611-0001/);
  });

  it('melebihi yang diminta → 400 (CHECK DB)', async () => {
    const res = await koreksi({ pinjaman_disetujui: 4_100_000, alasan });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0]).toMatchObject({
      field: 'pinjaman_disetujui',
      message: expect.stringMatching(/Rp4\.000\.000/),
    });
  });

  it('BR-08: di atas maks acuan wajib konfirmasi (gadai langsung, diminta > maks)', async () => {
    db.transaksiGadai.findUnique.mockResolvedValue(
      transaksi({ pinjaman_disetujui: 4_600_000n, pinjaman_diminta: 4_600_000n }),
    );
    const tanpa = await koreksi({ pinjaman_disetujui: 4_500_000, alasan });
    expect(tanpa.status).toBe(400);
    expect(tanpa.body.error.details[0].field).toBe('konfirmasi_di_atas_maks');
    const dengan = await koreksi({
      pinjaman_disetujui: 4_500_000,
      konfirmasi_di_atas_maks: true,
      alasan,
    });
    expect(dengan.status).toBe(200);
  });

  it('BR-08: maks ikut grade, sama dengan peninjauan (grade B: 5,5 jt × 85% × 80% = 3.740.000)', async () => {
    db.transaksiGadai.findUnique.mockResolvedValue(
      transaksi({ grade_kondisi: 'B', faktor_grade_snap: 0.85 }),
    );
    const res = await koreksi({ pinjaman_disetujui: 3_800_000, alasan });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0]).toMatchObject({
      field: 'konfirmasi_di_atas_maks',
      message: expect.stringMatching(/grade B Rp3\.740\.000/),
    });
    expect((await koreksi({ pinjaman_disetujui: 3_700_000, alasan })).status).toBe(200);
  });

  it('BR-08: pinjaman + grade dikoreksi bersamaan → maks memakai grade baru', async () => {
    const res = await koreksi({ pinjaman_disetujui: 3_800_000, grade_kondisi: 'B', alasan });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].message).toMatch(/grade B Rp3\.740\.000/);
  });

  it('gadai lama tanpa faktor grade → tetap memakai maks acuan', async () => {
    db.transaksiGadai.findUnique.mockResolvedValue(
      transaksi({ faktor_grade_snap: null, grade_kondisi: null }),
    );
    expect((await koreksi({ pinjaman_disetujui: 3_900_000, alasan })).status).toBe(200);
  });
});

describe('PATCH /transaksi/:kode — perbaikan review #43', () => {
  it('gadai langsung (diminta = disetujui) boleh dikoreksi naik; pinjaman_diminta ikut', async () => {
    const saat = new Date('2026-11-10T03:00:00Z');
    db.transaksiGadai.findUnique.mockResolvedValue(
      transaksi({
        pinjaman_disetujui: 100_000n,
        pinjaman_diminta: 100_000n,
        pengajuan: { diajukan_pada: saat, diterima_pada: saat },
      }),
    );
    const res = await koreksi({ pinjaman_disetujui: 1_000_000, alasan });
    expect(res.status).toBe(200);
    expect(db.transaksiGadai.updateMany.mock.calls[0][0]).toMatchObject({
      where: { pinjaman_disetujui: 100_000n },
      data: {
        pinjaman_disetujui: 1_000_000n,
        pinjaman_diminta: 1_000_000n,
        bunga_per_bulan: 20_000n,
      },
    });
  });

  it('tanggal yang tidak ada di kalender (31 Feb) → 400', async () => {
    const res = await koreksi({ tanggal_gadai: '2026-02-31', alasan });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0]).toMatchObject({
      field: 'tanggal_gadai',
      message: 'Tanggal gadai tidak ada di kalender.',
    });
  });

  it('tanggal sebelum pengajuan diterima → 400', async () => {
    const res = await koreksi({ tanggal_gadai: '1990-01-01', alasan });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].message).toMatch(/sebelum pengajuan diterima \(2026-11-02\)/);
    expect(db.transaksiGadai.updateMany).not.toHaveBeenCalled();
  });

  it('pinjaman sampai bunga Rp0 → 400, bukan 500', async () => {
    const res = await koreksi({ pinjaman_disetujui: 1, alasan });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].message).toMatch(/bunga per bulan menjadi Rp0/);
  });
});

describe('PATCH /transaksi/:kode — data barang', () => {
  it('lokasi & deskripsi boleh walau sudah ada pembayaran; pembayaran tidak dicek', async () => {
    db.pembayaranBunga.findFirst.mockResolvedValue({ kode_kuitansi: 'KW-261210-001' });
    const res = await koreksi({
      lokasi_barang: 'Rak B2',
      deskripsi: 'Laptop, charger hilang',
      alasan,
    });
    expect(res.status).toBe(200);
    expect(res.body.data.dikoreksi).toEqual(['deskripsi', 'lokasi_barang']);
    expect(db.pembayaranBunga.findFirst).not.toHaveBeenCalled();
    expect(db.transaksiGadai.updateMany.mock.calls[0][0].data).toEqual({
      deskripsi: 'Laptop, charger hilang',
      lokasi_barang: 'Rak B2',
    });
    expect(pemicu.perbaruiPrediksi).not.toHaveBeenCalled();
  });

  it('grade B → faktor & pinjaman disarankan dihitung ulang (85%)', async () => {
    const res = await koreksi({ grade_kondisi: 'B', alasan });
    expect(res.status).toBe(200);
    expect(db.transaksiGadai.updateMany.mock.calls[0][0].data).toEqual({
      grade_kondisi: 'B',
      faktor_grade_snap: 0.85,
      pinjaman_disarankan: 3_740_000n,
    });
  });

  it('hanya kolom yang benar-benar berubah yang dicatat', async () => {
    const res = await koreksi({ lokasi_barang: 'Rak A1', grade_kondisi: 'B', alasan });
    expect(res.body.data.dikoreksi).toEqual(['grade_kondisi']);
  });
});

describe('PATCH /transaksi/:kode — penolakan', () => {
  it('tidak ada yang berubah → 400', async () => {
    const res = await koreksi({ lokasi_barang: 'Rak A1', alasan });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].message).toBe('Tidak ada data yang berubah.');
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it.each([
    [{ lokasi_barang: 'Rak B2' }, 'alasan'],
    [{ lokasi_barang: 'Rak B2', alasan: 'typo' }, 'alasan'],
    [{ alasan }, ''],
    [{ tanggal_gadai: '2026-11-13', alasan }, 'tanggal_gadai'],
    [{ grade_kondisi: 'D', alasan }, 'grade_kondisi'],
  ])('body %j → 400', async (body, field) => {
    const res = await koreksi(body);
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.field)).toContain(field);
  });

  it('sudah Ditebus → 409; tidak ada → 404; bentrok → 409; anggota & pemilik → 403', async () => {
    db.transaksiGadai.findUnique.mockResolvedValueOnce(transaksi({ status: 'ditebus' }));
    expect((await koreksi({ lokasi_barang: 'Rak B2', alasan })).status).toBe(409);
    db.transaksiGadai.findUnique.mockResolvedValueOnce(null);
    expect((await koreksi({ lokasi_barang: 'Rak B2', alasan })).status).toBe(404);
    db.transaksiGadai.updateMany.mockResolvedValueOnce({ count: 0 });
    expect((await koreksi({ lokasi_barang: 'Rak B2', alasan })).status).toBe(409);
    expect(db.jejakAudit.create).not.toHaveBeenCalled();
    expect((await koreksi({ lokasi_barang: 'Rak B2', alasan }, 'anggota')).status).toBe(403);
    expect((await koreksi({ lokasi_barang: 'Rak B2', alasan }, 'pemilik')).status).toBe(403);
  });
});
