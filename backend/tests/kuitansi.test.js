/** Tes daftar Riwayat & kuitansi per halaman: empat sumber digabung terbaru dulu. Prisma tiruan. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  transaksiGadai: { findMany: vi.fn(), count: vi.fn() },
  pembayaranBunga: { findMany: vi.fn(), count: vi.fn() },
  penebusan: { findMany: vi.fn(), count: vi.fn() },
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { daftarKuitansi } = await import('../src/modules/kuitansi/kuitansi.service.js');

const app = createApp();
const token = (peran) =>
  `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`;

const T = {
  kode_verifikasi: 'ABC',
  nama_barang_snap: 'Laptop',
  status: 'gadai_aktif',
  anggota: { nama_sesuai_ktp: 'Budi', kode_anggota: 'AG-0001' },
};
const jam = (j) => new Date(`2026-12-10T${String(j).padStart(2, '0')}:00:00Z`);
const surat = (id, j) => ({
  ...T,
  id,
  kode: `GD-${id}`,
  tanggal_gadai: jam(j),
  pinjaman_disetujui: 1n,
});
const bayar = (id, j) => ({
  id,
  kode_kuitansi: `KW-B${id}`,
  tanggal_bayar: jam(j),
  dicatat_pada: jam(j),
  bulan_dari: 1,
  bulan_sampai: 1,
  nominal: 1n,
  metode: 'tunai',
  status: 'valid',
  alasan_batal: null,
  transaksi: { ...T, kode: 'GD-1' },
});
const tebus = (id, j) => ({
  id,
  kode_kuitansi: `KW-T${id}`,
  tanggal_tebus: jam(j),
  dicatat_pada: jam(j),
  pokok: 1n,
  bunga: 1n,
  metode: 'tunai',
  status: 'valid',
  alasan_batal: null,
  transaksi: { ...T, kode: 'GD-2' },
});

beforeEach(() => {
  vi.clearAllMocks();
  // Surat & tebus lama sama-sama dari transaksiGadai: dibedakan dari where.status.
  db.transaksiGadai.findMany.mockImplementation(async ({ where }) =>
    where.status ? [] : [surat(3, 9), surat(2, 6), surat(1, 1)],
  );
  db.transaksiGadai.count.mockImplementation(async ({ where }) => (where.status ? 0 : 3));
  db.pembayaranBunga.findMany.mockResolvedValue([bayar(2, 8), bayar(1, 5)]);
  db.pembayaranBunga.count.mockResolvedValue(2);
  db.penebusan.findMany.mockResolvedValue([tebus(1, 7)]);
  db.penebusan.count.mockResolvedValue(1);
});

describe('daftarKuitansi per halaman', () => {
  it('halaman 2 dari gabungan: tiap sumber ambil page×limit teratas, lalu dipotong', async () => {
    const { data, meta } = await daftarKuitansi({ jenis: 'semua', page: 2, limit: 2 }, jam(12));
    // Urutan gabungan: GD-3 (09), KW-B2 (08), KW-T1 (07), GD-2 (06), KW-B1 (05), GD-1 (01).
    expect(data.map((k) => k.nomor)).toEqual(['KW-T1', 'GD-2']);
    expect(meta).toEqual({ page: 2, limit: 2, total: 6, total_halaman: 3 });
    expect(db.pembayaranBunga.findMany.mock.calls[0][0]).toMatchObject({
      orderBy: [{ dicatat_pada: 'desc' }, { id: 'desc' }],
      take: 4,
    });
    expect(data[0]).not.toHaveProperty('_urut');
  });

  it('waktu sama: urut surat, bayar, tebus, lalu id terbesar dulu', async () => {
    db.transaksiGadai.findMany.mockImplementation(async ({ where }) =>
      where.status ? [] : [surat(9, 5)],
    );
    db.pembayaranBunga.findMany.mockResolvedValue([bayar(4, 5), bayar(3, 5)]);
    db.penebusan.findMany.mockResolvedValue([tebus(1, 5)]);
    const { data } = await daftarKuitansi({ jenis: 'semua', page: 1, limit: 20 }, jam(12));
    expect(data.map((k) => k.nomor)).toEqual(['GD-9', 'KW-B4', 'KW-B3', 'KW-T1']);
  });

  it('jenis bayar: sumber lain tidak dibaca dan tidak dihitung', async () => {
    const { meta } = await daftarKuitansi({ jenis: 'bayar', page: 1, limit: 20 }, jam(12));
    expect(meta.total).toBe(2);
    expect(db.transaksiGadai.findMany).not.toHaveBeenCalled();
    expect(db.penebusan.count).not.toHaveBeenCalled();
  });
});

describe('GET /kuitansi', () => {
  const minta = (q, peran = 'pengurus') =>
    request(app).get(`/api/v1/kuitansi${q}`).set('Authorization', token(peran));

  it('bawaan halaman 1 isi 20 → { data, meta }', async () => {
    const res = await minta('');
    expect(res.status).toBe(200);
    expect(res.body.meta).toEqual({ page: 1, limit: 20, total: 6, total_halaman: 1 });
    expect(res.body.data).toHaveLength(6);
  });

  it('page/limit tidak valid → 400; selain pengurus → 403', async () => {
    expect((await minta('?page=0')).status).toBe(400);
    expect((await minta('?limit=101')).status).toBe(400);
    expect((await minta('', 'pemilik')).status).toBe(403);
  });
});
