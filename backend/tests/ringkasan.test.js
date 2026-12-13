/** Tes peringatan beranda pengurus (FR-20). Prisma tiruan. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  anggota: { count: vi.fn() },
  pengajuanGadai: { count: vi.fn(), findMany: vi.fn() },
  eskalasi: { count: vi.fn(), updateMany: vi.fn() },
  transaksiGadai: { findMany: vi.fn() },
  parameterGadai: { findMany: vi.fn() },
}));
const tandaiKedaluwarsa = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));
vi.mock('../src/modules/pengajuan/pengajuan.kedaluwarsa.js', () => ({ tandaiKedaluwarsa }));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');

const app = createApp();
const token = (peran) =>
  `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const ambil = (path, peran = 'pengurus') =>
  request(app).get(`/api/v1${path}`).set('Authorization', token(peran));

const sekarang = new Date('2026-11-25T03:00:00Z'); // 10.00 WIB
// Gadai 25 Juni; jatuh tempo mengikuti bulan terbayar.
const gadai = (jatuhTempo, terbayar) => ({
  kode: 'GD-2606-0001',
  nama_barang_snap: 'Laptop',
  tanggal_gadai: new Date('2026-06-20T03:00:00Z'),
  jatuh_tempo: new Date(`${jatuhTempo}T00:00:00Z`),
  pinjaman_disetujui: 1_000_000n,
  bunga_per_bulan: 20_000n,
  anggota: { kode_anggota: 'AG-0001', nama_sesuai_ktp: 'Budi Contoh' },
  pembayaran_bunga: terbayar ? [{ bulan_sampai: terbayar }] : [],
  _count: { bukti_pembayaran: 0 },
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'], now: sekarang });
  db.anggota.count.mockResolvedValue(2);
  db.pengajuanGadai.count.mockImplementation(async ({ where }) =>
    where.batas_kedatangan ? 1 : { diajukan: 4, diterima: 3 }[where.status],
  );
  db.parameterGadai.findMany.mockResolvedValue([
    { kunci: 'ambang_jatuh_tempo_hari', nilai: '7' },
    { kunci: 'batas_lelang_bulan', nilai: '4' },
  ]);
  db.transaksiGadai.findMany.mockResolvedValue([
    gadai('2026-07-20', 0), // 5 bulan tertunggak → siap lelang
    gadai('2026-10-20', 3), // 2 bulan → menunggak
    gadai('2026-11-20', 4), // 1 bulan → menunggak
    gadai('2027-01-20', 6), // lancar
  ]);
});
afterEach(() => vi.useRealTimers());

describe('GET /ringkasan', () => {
  it('jumlah per peringatan; kedaluwarsa ditandai sebelum dihitung', async () => {
    const res = await ambil('/ringkasan');
    expect(res.status).toBe(200);
    expect(res.body.data.peringatan).toEqual({
      pendaftaran_baru: 2,
      pengajuan_baru: 4,
      menunggu_kedatangan: 3,
      akan_kedaluwarsa: 1,
      berisiko: { siap_lelang: 1, mendekati_lelang: 0, menunggak: 2, mendekati_jatuh_tempo: 0 },
    });
    expect(tandaiKedaluwarsa.mock.invocationCallOrder[0]).toBeLessThan(
      db.pengajuanGadai.count.mock.invocationCallOrder[0],
    );
    expect(db.anggota.count).toHaveBeenCalledWith({ where: { status_akun: 'menunggu' } });
  });

  it('syarat hitungan sama dengan syarat daftar di halaman tujuan', async () => {
    db.pengajuanGadai.findMany.mockResolvedValue([]);
    await ambil('/ringkasan');
    for (const s of ['diajukan', 'diterima', 'akan_kedaluwarsa'])
      expect((await ambil(`/pengajuan?status=${s}`)).status).toBe(200);
    const dihitung = db.pengajuanGadai.count.mock.calls.map(([a]) => a.where);
    const didaftar = db.pengajuanGadai.findMany.mock.calls.map(([a]) => a.where);
    expect(dihitung).toEqual(didaftar);
    expect(didaftar[2]).toEqual({
      status: 'diterima',
      batas_kedatangan: { lte: new Date('2026-11-26T03:00:00Z') }, // 24 jam ke depan
    });
  });

  it('pemilik boleh; anggota → 403; tanpa token → 401', async () => {
    expect((await ambil('/ringkasan', 'pemilik')).status).toBe(200);
    expect((await ambil('/ringkasan', 'anggota')).status).toBe(403);
    expect((await request(app).get('/api/v1/ringkasan')).status).toBe(401);
  });

  it('status pengajuan tidak dikenal → 400', async () => {
    expect((await ambil('/pengajuan?status=ngawur')).status).toBe(400);
  });
});

describe('GET /ringkasan/lencana', () => {
  it('hanya hitungan badge menu: pendaftaran, pengajuan diajukan, sesi pesan menunggu', async () => {
    db.eskalasi.count.mockResolvedValue(5);
    const res = await ambil('/ringkasan/lencana');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ pendaftaran: 2, pengajuan: 4, eskalasi: 5 });
    expect(db.anggota.count).toHaveBeenCalledWith({ where: { status_akun: 'menunggu' } });
    expect(db.pengajuanGadai.count).toHaveBeenCalledWith({ where: { status: 'diajukan' } });
    expect(db.eskalasi.count).toHaveBeenCalledWith({ where: { status: 'menunggu' } });
    // Sesi lewat waktu ditutup dulu supaya tidak ikut terhitung; baris data tidak dimuat.
    expect(db.eskalasi.updateMany.mock.invocationCallOrder[0]).toBeLessThan(
      db.eskalasi.count.mock.invocationCallOrder[0],
    );
    expect(db.pengajuanGadai.findMany).not.toHaveBeenCalled();
  });

  it('khusus pengurus', async () => {
    expect((await ambil('/ringkasan/lencana', 'pemilik')).status).toBe(403);
    expect((await ambil('/ringkasan/lencana', 'anggota')).status).toBe(403);
  });
});
