/**
 * Tes Gadai Saya (FR-39, BR-02, BR-03, BR-05, BR-09). Penanggung jawab: Hafizh.
 * Prisma diganti tiruan; angka contoh dari kasus uji tagihan.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  anggota: { findUnique: vi.fn() },
  transaksiGadai: { findMany: vi.fn(), findFirst: vi.fn() },
  pembayaranBunga: { findMany: vi.fn() },
  parameterGadai: { findMany: vi.fn() },
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { ringkasGadai, jadwalBunga } = await import('../src/modules/transaksi/transaksi.anggota.js');

const app = createApp();
const tgl = (s) => new Date(`${s}T00:00:00Z`);
const bayar = (dari, sampai = dari) => ({
  kode_kuitansi: `KW-261010-00${dari}`,
  tanggal_bayar: new Date('2026-10-10T03:00:00Z'),
  bulan_dari: dari,
  bulan_sampai: sampai,
  nominal: 70_000n,
  metode: 'tunai',
});
const gadai = (ubah = {}) => ({
  kode: 'GD-2609-0024',
  nama_barang_snap: 'Laptop Asus',
  jumlah: '1',
  status: 'gadai_aktif',
  pinjaman_disetujui: 3_500_000n,
  bunga_persen: '2',
  bunga_per_bulan: 70_000n,
  tanggal_gadai: new Date('2026-09-10T03:00:00Z'),
  jatuh_tempo: tgl('2026-10-10'),
  tanggal_tebus: null,
  pokok_tebus: null,
  bunga_tebus: null,
  tanggal_lelang: null,
  jenis_barang: { nama: 'Laptop', satuan: 'unit' },
  _count: { bukti_pembayaran: 0 },
  pembayaran_bunga: [],
  ...ubah,
});

describe('ringkasGadai', () => {
  it('bulan pertama: tebus = pokok + 1 bunga', () =>
    expect(ringkasGadai(gadai(), tgl('2026-10-05'))).toMatchObject({
      biaya_tebus: 3_570_000,
      tagihan_bunga: 70_000,
      hari_ke_jatuh_tempo: 5,
      jatuh_tempo_terlewat: 0,
    }));

  it('pinjaman 5 juta, bunga 3 bulan belum dibayar → 5.300.000', () =>
    expect(
      ringkasGadai(
        gadai({ pinjaman_disetujui: 5_000_000n, bunga_per_bulan: 100_000n }),
        tgl('2026-11-25'),
      ),
    ).toMatchObject({ biaya_tebus: 5_300_000, bulan_belum_dibayar: 3, jatuh_tempo_terlewat: 2 }));

  it('pinjaman 3 juta, bulan 1–2 dibayar, tebus bulan ke-4 → 3.120.000', () =>
    expect(
      ringkasGadai(
        gadai({
          pinjaman_disetujui: 3_000_000n,
          jatuh_tempo: tgl('2026-12-10'),
          pembayaran_bunga: [bayar(1, 2)],
        }),
        tgl('2026-12-20'),
      ),
    ).toMatchObject({ biaya_tebus: 3_120_000, bulan_terbayar: 2, jatuh_tempo_terlewat: 1 }));

  it('tepat di hari jatuh tempo belum dihitung terlewat', () =>
    expect(ringkasGadai(gadai(), tgl('2026-10-10'))).toMatchObject({
      hari_ke_jatuh_tempo: 0,
      jatuh_tempo_terlewat: 0,
    }));

  it('gadai dini hari WIB memakai tanggal WIB, bukan UTC', () =>
    expect(
      ringkasGadai(gadai({ tanggal_gadai: new Date('2026-09-09T18:30:00Z') }), tgl('2026-09-20')),
    ).toMatchObject({ tanggal_gadai: '2026-09-10' }));

  it('sudah ditebus: tanpa tagihan, total sesuai pelunasan', () =>
    expect(
      ringkasGadai(
        gadai({
          status: 'ditebus',
          tanggal_tebus: new Date('2026-10-01T03:00:00Z'),
          pokok_tebus: 3_500_000n,
          bunga_tebus: 70_000n,
        }),
        tgl('2027-05-01'),
      ),
    ).toMatchObject({
      biaya_tebus: null,
      hari_ke_jatuh_tempo: null,
      jatuh_tempo_terlewat: 0,
      total_tebus: 3_570_000,
    }));
});

describe('jadwalBunga', () => {
  const status = (t, hari) => jadwalBunga(t, ringkasGadai(t, hari), 4).map((j) => j.status);

  it('bulan 1 dibayar → berikutnya bulan 2, sisanya akan datang', () =>
    expect(
      status(
        gadai({ pembayaran_bunga: [bayar(1)], jatuh_tempo: tgl('2026-11-10') }),
        tgl('2026-11-05'),
      ),
    ).toEqual(['dibayar', 'berikutnya', 'akan_datang', 'akan_datang']));

  it('2 jatuh tempo lewat ditandai terlewat', () =>
    expect(status(gadai(), tgl('2026-11-25'))).toEqual([
      'terlewat',
      'terlewat',
      'berikutnya',
      'akan_datang',
    ]));

  it('perpanjangan lebih dari masa gadai tetap tampil bulan berikutnya', () =>
    expect(
      status(
        gadai({ pembayaran_bunga: [bayar(1, 6)], jatuh_tempo: tgl('2027-04-10') }),
        tgl('2027-03-20'),
      ),
    ).toEqual([...Array(6).fill('dibayar'), 'berikutnya']));

  it('sudah ditebus: hanya bulan yang dibayar', () =>
    expect(
      status(gadai({ status: 'ditebus', pembayaran_bunga: [bayar(1)] }), tgl('2027-01-01')),
    ).toEqual(['dibayar']));
});

describe('GET /transaksi & /transaksi/:kode', () => {
  const token = (peran) =>
    `Bearer ${jwt.sign({ id: 3, peran, status_akun: 'aktif' }, env.jwtSecret, { noTimestamp: true })}`;
  const get = (url, t = token('anggota')) =>
    request(app).get(`/api/v1/transaksi${url}`).set('Authorization', t);

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-05T03:00:00Z') });
    db.anggota.findUnique.mockResolvedValue({ id: 10 });
    db.transaksiGadai.findMany.mockResolvedValue([gadai()]);
    db.transaksiGadai.findFirst.mockResolvedValue(null);
    db.parameterGadai.findMany.mockResolvedValue([
      { kunci: 'ambang_jatuh_tempo_hari', nilai: '7' },
      { kunci: 'masa_gadai_bulan', nilai: '4' },
    ]);
  });
  afterEach(() => vi.useRealTimers());

  it('daftar hanya milik anggota dari token; parameter URL diabaikan', async () => {
    const res = await get('?anggota_id=99');
    expect(res.status).toBe(200);
    expect(db.anggota.findUnique.mock.calls[0][0].where).toEqual({ pengguna_id: 3 });
    expect(db.transaksiGadai.findMany.mock.calls[0][0].where).toEqual({ anggota_id: 10 });
    expect(res.body.ambang_hari).toBe(7);
    expect(res.body.transaksi[0]).toMatchObject({ kode: 'GD-2609-0024', biaya_tebus: 3_570_000 });
  });

  it('pembayaran batal tidak ikut dibaca (BR-09)', async () => {
    await get('');
    expect(db.transaksiGadai.findMany.mock.calls[0][0].select.pembayaran_bunga.where).toEqual({
      status: 'valid',
    });
  });

  it('detail milik sendiri memuat jadwal dan riwayat, termasuk pembayaran yang dibatalkan', async () => {
    db.transaksiGadai.findFirst.mockResolvedValue(gadai({ pembayaran_bunga: [bayar(1)] }));
    db.pembayaranBunga.findMany.mockResolvedValue([
      { ...bayar(2), kode_kuitansi: 'KW-261011-001', status: 'batal', alasan_batal: 'Salah catat' },
      { ...bayar(1), status: 'valid', alasan_batal: null },
    ]);
    const res = await get('/GD-2609-0024');
    expect(res.status).toBe(200);
    expect(db.transaksiGadai.findFirst.mock.calls[0][0].where).toEqual({
      kode: 'GD-2609-0024',
      anggota_id: 10,
    });
    expect(res.body.jadwal).toHaveLength(4);
    // Jadwal tetap dari pembayaran valid saja: bulan 2 yang dibatalkan belum dibayar.
    expect(res.body.jadwal.map((j) => j.status).slice(0, 2)).toEqual([
      'dibayar',
      expect.not.stringMatching(/^dibayar$/),
    ]);
    expect(res.body.riwayat).toMatchObject([
      {
        kode_kuitansi: 'KW-261011-001',
        status: 'batal',
        alasan_batal: 'Salah catat',
        nominal: 70_000,
      },
      { kode_kuitansi: 'KW-261010-001', status: 'valid', nominal: 70_000 },
    ]);
    expect(db.pembayaranBunga.findMany.mock.calls[0][0].where).toEqual({
      transaksi: { kode: 'GD-2609-0024', anggota_id: 10 },
    });
  });

  it('gadai anggota lain → 404', async () => {
    expect((await get('/GD-2609-0024')).status).toBe(404);
  });

  it('tanpa token → 401, pengurus → 403, kode asal → 400', async () => {
    expect((await request(app).get('/api/v1/transaksi')).status).toBe(401);
    expect((await get('', token('pengurus'))).status).toBe(403);
    expect((await get('/abc')).status).toBe(400);
  });
});
