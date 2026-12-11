/** Tes peninjauan barang + pembuatan transaksi gadai (FR-36, BR-02, BR-03, BR-08). Prisma tiruan. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  pengajuanGadai: { findUnique: vi.fn(), updateMany: vi.fn() },
  transaksiGadai: { findFirst: vi.fn(), create: vi.fn() },
  jejakAudit: { create: vi.fn() },
  parameterGadai: { findMany: vi.fn() },
  $transaction: vi.fn(),
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));
const pemicu = vi.hoisted(() => ({ perbaruiPrediksi: vi.fn() }));
vi.mock('../src/modules/prediksi/prediksi.service.js', async (asli) => ({
  ...(await asli()),
  perbaruiPrediksi: pemicu.perbaruiPrediksi, // FR-19: prediksi diperbarui setelah kejadian
}));
// Kedaluwarsa otomatis dites terpisah di pengajuan-kedaluwarsa.test.js.
vi.mock('../src/modules/pengajuan/pengajuan.kedaluwarsa.js', () => ({
  tandaiKedaluwarsa: vi.fn(),
}));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');

const app = createApp();
const token = (peran) =>
  `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const KODE = 'PG-2611-0001';
const pengajuan = {
  id: 5,
  kode: KODE,
  status: 'diterima',
  anggota_id: 10,
  jenis_barang_id: 1,
  merek_id: 2,
  jumlah: 1,
  deskripsi: 'Laptop mulus',
  nama_barang_snap: 'Laptop Asus',
  nilai_acuan_snap: 5_000_000n,
  persen_snap: 80,
  sumber_acuan: 'merek',
  estimasi_taksiran: 5_000_000n,
  pinjaman_maks: 4_000_000n,
  pinjaman_diminta: 3_500_000n,
};
const tinjau = (body, peran = 'pengurus') =>
  request(app)
    .post(`/api/v1/pengajuan/${KODE}/peninjauan`)
    .set('Authorization', token(peran))
    .send(body);
const simpan = (ubah = {}) =>
  tinjau({ aksi: 'simpan', pinjaman_disetujui: 3_500_000, lokasi_barang: 'Rak A-03', ...ubah });

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-10T03:00:00Z')); // 10 Nov 10.00 WIB
  db.$transaction.mockImplementation((fn) => fn(db));
  db.pengajuanGadai.findUnique.mockResolvedValue(pengajuan);
  db.pengajuanGadai.updateMany.mockResolvedValue({ count: 1 });
  db.transaksiGadai.findFirst.mockResolvedValue({ kode: 'GD-2611-0004' });
  db.transaksiGadai.create.mockImplementation(({ data }) =>
    Promise.resolve({ id: 99, kode: data.kode, kode_verifikasi: data.kode_verifikasi }),
  );
  db.parameterGadai.findMany.mockResolvedValue([
    { kunci: 'bunga_persen', nilai: '2' },
    { kunci: 'faktor_grade_a', nilai: '1' },
    { kunci: 'faktor_grade_b', nilai: '0.85' },
  ]);
});
afterEach(() => vi.useRealTimers());

describe('POST /pengajuan/:kode/peninjauan — simpan', () => {
  it('membuat GD aktif: bunga 2%, jatuh tempo +1 bulan, pengajuan selesai', async () => {
    const res = await simpan();
    expect(res.status).toBe(201);
    expect(res.body.pengajuan).toEqual({ kode: KODE, status: 'selesai' });
    expect(res.body.transaksi).toMatchObject({
      kode: 'GD-2611-0005',
      status: 'gadai_aktif',
      bunga_per_bulan: 70_000,
      tanggal_gadai: '2026-11-10',
      jatuh_tempo: '2026-12-10',
      pinjaman_disarankan: 4_000_000,
      di_atas_maks: false,
    });
    expect(res.body.transaksi.kode_verifikasi).toMatch(/^[A-Z2-9]{6}$/);
    expect(db.pengajuanGadai.updateMany.mock.calls[0][0].where).toEqual({
      kode: KODE,
      status: 'diterima',
    });
    const data = db.transaksiGadai.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ pengajuan_id: 5, lokasi_barang: 'Rak A-03', dibuat_oleh: 7 });
    expect(data.jatuh_tempo.toISOString()).toBe('2026-12-10T00:00:00.000Z');
    // FR-31: pembuatan transaksi dari peninjauan selalu dicatat.
    expect(db.jejakAudit.create).toHaveBeenCalledTimes(1);
    expect(db.jejakAudit.create.mock.calls[0][0].data).toMatchObject({
      entitas: 'TransaksiGadai',
      entitas_id: 99,
      aksi: 'tambah',
      pelaku_id: 7,
    });
    expect(pemicu.perbaruiPrediksi).toHaveBeenCalledWith(99);
  });

  it('tanggal gadai mengikuti WIB: 31 Jan 23.30 WIB → jatuh tempo 28 Feb', async () => {
    vi.setSystemTime(new Date('2027-01-31T16:30:00Z'));
    const res = await simpan();
    expect(res.body.transaksi).toMatchObject({
      tanggal_gadai: '2027-01-31',
      jatuh_tempo: '2027-02-28',
    });
  });

  it('grade B → pinjaman disarankan 85%', async () => {
    const res = await simpan({ grade_kondisi: 'B', pinjaman_disetujui: 3_400_000 });
    expect(res.body.transaksi.pinjaman_disarankan).toBe(3_400_000);
    expect(res.body.transaksi.di_atas_maks).toBe(false);
  });

  it('BR-08: maks ikut grade; di atas maks grade B tanpa konfirmasi → 400', async () => {
    const res = await simpan({ grade_kondisi: 'B' });
    expect(res.status).toBe(400);
    expect(res.body.error.details[0]).toEqual({
      field: 'konfirmasi_di_atas_maks',
      message:
        'Pinjaman melebihi maksimal grade B Rp3.400.000. Centang konfirmasi untuk melanjutkan.',
    });
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('BR-08: di atas maks grade B dengan konfirmasi → 201 dan tercatat di jejak audit', async () => {
    const res = await simpan({ grade_kondisi: 'B', konfirmasi_di_atas_maks: true });
    expect(res.status).toBe(201);
    expect(res.body.transaksi.di_atas_maks).toBe(true);
    expect(db.jejakAudit.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        entitas: 'TransaksiGadai',
        entitas_id: 99,
        aksi: 'pinjaman_di_atas_maks',
        nilai_lama: JSON.stringify({ pinjaman_maks: 3_400_000, grade_kondisi: 'B' }),
        nilai_baru: JSON.stringify({ pinjaman_disetujui: 3_500_000 }),
        pelaku_id: 7,
      }),
    });
  });

  it('pinjaman 0 atau negatif → 400', async () => {
    expect((await simpan({ pinjaman_disetujui: 0 })).status).toBe(400);
    expect((await simpan({ pinjaman_disetujui: -1 })).status).toBe(400);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('lokasi kosong atau > 30 karakter → 400', async () => {
    expect((await simpan({ lokasi_barang: '' })).status).toBe(400);
    expect((await simpan({ lokasi_barang: 'x'.repeat(31) })).status).toBe(400);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  // CHECK transaksi: disetujui ≤ diminta, walau dikonfirmasi di atas maks.
  it('melebihi pinjaman yang diminta → 400, walau dengan konfirmasi', async () => {
    for (const ubah of [
      { pinjaman_disetujui: 3_600_000 },
      { pinjaman_disetujui: 4_500_000, konfirmasi_di_atas_maks: true },
    ]) {
      const res = await simpan(ubah);
      expect(res.status).toBe(400);
      expect(res.body.error.details[0]).toMatchObject({
        field: 'pinjaman_disetujui',
        message: expect.stringMatching(
          /tidak boleh melebihi yang diminta anggota \(Rp3\.500\.000\)/,
        ),
      });
    }
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('di bawah yang diminta boleh → 201', async () => {
    const res = await simpan({ pinjaman_disetujui: 3_000_000 });
    expect(res.status).toBe(201);
    expect(res.body.transaksi.pinjaman_disetujui).toBe(3_000_000);
  });

  it('status bukan Diterima → 409', async () => {
    db.pengajuanGadai.findUnique.mockResolvedValue({ ...pengajuan, status: 'diajukan' });
    expect((await simpan()).status).toBe(409);
  });

  it('kalah balapan dengan pengurus lain → 409, transaksi tidak dibuat', async () => {
    db.pengajuanGadai.updateMany.mockResolvedValue({ count: 0 });
    expect((await simpan()).status).toBe(409);
    expect(db.transaksiGadai.create).not.toHaveBeenCalled();
    expect(pemicu.perbaruiPrediksi).not.toHaveBeenCalled();
  });

  it('kode tidak ada → 404; anggota → 403', async () => {
    db.pengajuanGadai.findUnique.mockResolvedValue(null);
    expect((await simpan()).status).toBe(404);
    expect((await tinjau({ aksi: 'tolak', alasan: 'Barang rusak' }, 'anggota')).status).toBe(403);
  });
});

describe('POST /pengajuan/:kode/peninjauan — tolak', () => {
  it('tolak setelah cek fisik → ditolak tahap peninjauan', async () => {
    const res = await tinjau({ aksi: 'tolak', alasan: 'Layar retak, tidak sesuai foto' });
    expect(res.status).toBe(200);
    expect(res.body.pengajuan.status).toBe('ditolak');
    expect(db.pengajuanGadai.updateMany.mock.calls[0][0].data).toMatchObject({
      status: 'ditolak',
      tahap_tolak: 'peninjauan',
    });
    expect(pemicu.perbaruiPrediksi).not.toHaveBeenCalled();
  });

  it('tolak tanpa alasan → 400', async () => {
    expect((await tinjau({ aksi: 'tolak' })).status).toBe(400);
  });
});
