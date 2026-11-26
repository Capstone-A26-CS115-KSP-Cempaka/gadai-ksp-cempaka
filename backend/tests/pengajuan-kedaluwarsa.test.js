/** Tes pengajuan otomatis kedaluwarsa setelah batas kedatangan (BR-13). Prisma tiruan. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const db = vi.hoisted(() => ({
  pengajuanGadai: { findMany: vi.fn(), findUnique: vi.fn(), updateMany: vi.fn() },
}));
const kirimNotifikasi = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));
vi.mock('../src/modules/notifikasi/notifikasi.service.js', () => ({ kirimNotifikasi }));

const { tandaiKedaluwarsa } = await import('../src/modules/pengajuan/pengajuan.kedaluwarsa.js');
const { batasKedatangan, daftarPengajuan } =
  await import('../src/modules/pengajuan/pengajuan.pengurus.js');
const { tinjauPengajuan } = await import('../src/modules/pengajuan/pengajuan.peninjauan.js');

// Diterima 2 Nov 2026 14.12 WIB → batas 9 Nov 23.59.59 WIB.
const batas = batasKedatangan(new Date('2026-11-02T07:12:00Z'), 7);
const sekarang = new Date('2026-11-10T01:00:00Z'); // 10 Nov 08.00 WIB

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(sekarang);
  db.pengajuanGadai.findMany.mockResolvedValue([]);
  db.pengajuanGadai.updateMany.mockResolvedValue({ count: 1 });
});
afterEach(() => vi.useRealTimers());

describe('tandaiKedaluwarsa', () => {
  it('batas kedatangan 9 Nov 23.59.59 WIB', () => {
    expect(batas).toEqual(new Date('2026-11-09T16:59:59Z'));
  });

  it('hanya Diterima yang batasnya sudah lewat, digabung dengan saringan', async () => {
    await tandaiKedaluwarsa({ anggota_id: 4 });
    expect(db.pengajuanGadai.findMany.mock.calls[0][0].where).toEqual({
      anggota_id: 4,
      status: 'diterima',
      batas_kedatangan: { lt: sekarang },
    });
    expect(db.pengajuanGadai.updateMany).not.toHaveBeenCalled();
    expect(kirimNotifikasi).not.toHaveBeenCalled();
  });

  it('tepat di batas belum kedaluwarsa (lt, bukan lte)', async () => {
    vi.setSystemTime(batas);
    await tandaiKedaluwarsa();
    expect(db.pengajuanGadai.findMany.mock.calls[0][0].where.batas_kedatangan).toEqual({
      lt: batas,
    });
  });

  it('lewat batas → Kedaluwarsa + satu notifikasi; yang sudah diubah permintaan lain dilewati', async () => {
    db.pengajuanGadai.findMany.mockResolvedValue([
      { kode: 'PG-2611-0020' },
      { kode: 'PG-2611-0021' },
    ]);
    db.pengajuanGadai.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 0 });
    await tandaiKedaluwarsa();
    expect(db.pengajuanGadai.updateMany.mock.calls.map(([a]) => a)).toEqual([
      { where: { kode: 'PG-2611-0020', status: 'diterima' }, data: { status: 'kedaluwarsa' } },
      { where: { kode: 'PG-2611-0021', status: 'diterima' }, data: { status: 'kedaluwarsa' } },
    ]);
    expect(kirimNotifikasi.mock.calls).toEqual([['pengajuan_kedaluwarsa', 'PG-2611-0020']]);
  });
});

describe('dipanggil sebelum data dibaca', () => {
  it('daftar pengurus: kedaluwarsa ditandai dulu, baru daftar dimuat', async () => {
    await daftarPengajuan({});
    const [sapu, daftar] = db.pengajuanGadai.findMany.mock.calls.map(([a]) => a.where);
    expect(sapu.status).toBe('diterima');
    expect(daftar).toEqual({});
  });

  it('peninjauan pengajuan yang lewat batas → 409, GD tidak dibuat', async () => {
    db.pengajuanGadai.findMany.mockResolvedValue([{ kode: 'PG-2611-0020' }]);
    db.pengajuanGadai.findUnique.mockResolvedValue({ kode: 'PG-2611-0020', status: 'kedaluwarsa' });
    await expect(tinjauPengajuan(7, 'PG-2611-0020', { aksi: 'simpan' })).rejects.toMatchObject({
      status: 409,
      message: expect.stringMatching(/kedaluwarsa/),
    });
    expect(db.pengajuanGadai.findMany.mock.calls[0][0].where.kode).toBe('PG-2611-0020');
  });
});
