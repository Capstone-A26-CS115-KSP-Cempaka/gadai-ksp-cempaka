/**
 * Tes endpoint analitik (Prisma di-mock): hak akses, validasi query, periode bawaan,
 * filter pengambilan data, dan bentuk respons.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');

const app = createApp();
const token = (peran) =>
  `Bearer ${jwt.sign({ id: 9, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const ambil = (url, peran = 'pemilik') =>
  request(app).get(`/api/v1/analitik${url}`).set('Authorization', token(peran));

const BAGIAN = [
  'tunggakan',
  'transaksi-harian',
  'pendapatan-bunga',
  'jenis-barang',
  'penyelesaian',
  'rfm',
  'binning',
  'wilayah',
  'barang-masuk',
];

// Dua gadai: G1 (Motor) ditebus 10 Okt, G2 (TV) masih aktif dan menunggak per 31 Okt 2026.
const TRANSAKSI = [
  {
    id: 1,
    kode: 'GD-2608-0001',
    anggota_id: 5,
    pinjaman_disetujui: 12_000_000n,
    tanggal_gadai: new Date('2026-08-03T02:00:00Z'),
    tanggal_tebus: new Date('2026-10-10T03:00:00Z'),
    tanggal_lelang: null,
    bunga_tebus: 240_000n,
    jenis_barang: { nama: 'Motor' },
  },
  {
    id: 2,
    kode: 'GD-2609-0001',
    anggota_id: 6,
    pinjaman_disetujui: 800_000n,
    tanggal_gadai: new Date('2026-09-01T02:00:00Z'),
    tanggal_tebus: null,
    tanggal_lelang: null,
    bunga_tebus: null,
    jenis_barang: { nama: 'TV' },
  },
];
const PEMBAYARAN = [
  {
    transaksi_id: 1,
    tanggal_bayar: new Date('2026-09-03T02:00:00Z'),
    bulan_sampai: 1,
    nominal: 240_000n,
  },
];
const ANGGOTA = [
  {
    id: 5,
    alamat: 'Desa A, Kec. Mejayan, Kab. Madiun',
    kode_anggota: 'AG-0005',
    nama_sesuai_ktp: 'Siti',
    nomor_telepon: '081200000005',
  },
  {
    id: 6,
    alamat: 'Desa B, Kec. Wonoasri, Kab. Madiun',
    kode_anggota: 'AG-0006',
    nama_sesuai_ktp: 'Budi',
    nomor_telepon: '081200000006',
  },
];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-24T05:00:00Z')); // 24 Nov 2026 12.00 WIB
  db.transaksiGadai = {
    findMany: vi.fn().mockResolvedValue(TRANSAKSI),
    aggregate: vi.fn().mockResolvedValue({ _min: { tanggal_gadai: TRANSAKSI[0].tanggal_gadai } }),
    findFirst: vi.fn().mockResolvedValue({ id: 1 }),
  };
  db.pembayaranBunga = { findMany: vi.fn().mockResolvedValue(PEMBAYARAN) };
  db.anggota = { findMany: vi.fn().mockResolvedValue(ANGGOTA) };
});
afterEach(() => vi.useRealTimers());

describe('hak akses', () => {
  it('tanpa token → 401', async () => {
    const res = await request(app).get('/api/v1/analitik/tunggakan');
    expect(res.status).toBe(401);
  });

  it.each(['pengurus', 'anggota'])('peran %s → 403', async (peran) => {
    const res = await ambil('/tunggakan', peran);
    expect(res.status).toBe(403);
    expect(db.transaksiGadai.findMany).not.toHaveBeenCalled();
  });
});

describe('validasi query', () => {
  it.each([
    'bulan_akhir=2026-13',
    'bulan_akhir=2026-1',
    'bulan_akhir=1999-12',
    'bulan_akhir=2026-12', // melewati bulan berjalan (Nov 2026)
    'jumlah_bulan=0',
    'jumlah_bulan=25',
    'jumlah_bulan=1.5',
    'jumlah_bulan=abc',
  ])('%s → 400', async (q) => {
    const res = await ambil(`/tunggakan?${q}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDASI_GAGAL');
  });

  it('bagian yang tidak dikenal → 404', async () => {
    expect((await ambil('/tidak-ada')).status).toBe(404);
  });
});

describe('periode', () => {
  it('bawaan: 6 bulan sampai bulan lalu; data diambil sebelum 1 Nov 00.00 WIB', async () => {
    const res = await ambil('/tunggakan');
    expect(res.status).toBe(200);
    expect(res.body.data.periode).toEqual({
      dari: '2026-05',
      sampai: '2026-10',
      batas: '2026-10-31T23:59:59+07:00',
      sementara: false,
    });
    const batasUtc = new Date('2026-10-31T17:00:00Z');
    expect(db.transaksiGadai.findMany.mock.calls[0][0].where).toEqual({
      tanggal_gadai: { lt: batasUtc },
    });
    expect(db.pembayaranBunga.findMany.mock.calls[0][0].where).toEqual({
      status: 'valid',
      tanggal_bayar: { lt: batasUtc },
    });
  });

  it('pendapatan bunga bawaan 12 bulan', async () => {
    const res = await ambil('/pendapatan-bunga');
    expect(res.body.data.periode.dari).toBe('2025-11');
    expect(res.body.data.per_bulan).toHaveLength(12);
  });

  it('bulan_akhir & jumlah_bulan dari query', async () => {
    const res = await ambil('/tunggakan?bulan_akhir=2026-09&jumlah_bulan=3');
    expect(res.body.data.periode).toMatchObject({
      dari: '2026-07',
      sampai: '2026-09',
      sementara: false,
    });
    expect(res.body.data.per_bulan.map((b) => b.bulan)).toEqual(['2026-07', '2026-08', '2026-09']);
  });

  it('bulan berjalan ditandai sementara, batas = sekarang', async () => {
    const res = await ambil('/tunggakan?bulan_akhir=2026-11');
    expect(res.body.data.periode).toMatchObject({
      sampai: '2026-11',
      batas: '2026-11-24T12:00:00+07:00',
      sementara: true,
    });
  });

  it.each(['jenis-barang', 'rfm', 'binning', 'wilayah'])(
    '%s: snapshot satu bulan, jumlah_bulan diabaikan',
    async (b) => {
      for (const q of ['', '?jumlah_bulan=3', '?jumlah_bulan=abc']) {
        const res = await ambil(`/${b}${q}`);
        expect(res.status).toBe(200);
        expect(res.body.data.periode).toMatchObject({ dari: '2026-10', sampai: '2026-10' });
      }
      const lalu = await ambil(`/${b}?bulan_akhir=2026-09&jumlah_bulan=6`);
      expect(lalu.body.data.periode).toMatchObject({ dari: '2026-09', sampai: '2026-09' });
    },
  );
});

describe('data yang diambil', () => {
  it('rfm, jenis-barang, penyelesaian tidak mengambil pembayaran', async () => {
    for (const b of ['rfm', 'jenis-barang', 'penyelesaian']) await ambil(`/${b}`);
    expect(db.pembayaranBunga.findMany).not.toHaveBeenCalled();
    expect(db.anggota.findMany).not.toHaveBeenCalled();
  });

  it('wilayah mengambil alamat anggota yang punya transaksi', async () => {
    await ambil('/wilayah');
    expect(db.anggota.findMany.mock.calls[0][0].where).toEqual({
      transaksi: { some: { tanggal_gadai: { lt: new Date('2026-10-31T17:00:00Z') } } },
    });
  });
});

describe('respons', () => {
  it.each(BAGIAN)('%s → 200 dengan periode', async (b) => {
    const res = await ambil(`/${b}`);
    expect(res.status).toBe(200);
    expect(res.body.data.periode.sampai).toBe('2026-10');
  });

  it('tunggakan per 31 Okt: G2 menunggak (jatuh tempo 1 Okt, belum bayar)', async () => {
    const { data } = (await ambil('/tunggakan')).body;
    expect(data.per_bulan.at(-1)).toEqual({
      bulan: '2026-10',
      gadai_aktif: 1,
      menunggak: 1,
      persen: 100,
      pinjaman_menunggak: 800_000,
    });
  });

  it('nominal BigInt dikirim sebagai angka', async () => {
    const { data } = (await ambil('/pendapatan-bunga')).body;
    expect(data.per_bulan.find((b) => b.bulan === '2026-09').bayar_bunga).toBe(240_000);
    expect(data.per_bulan.find((b) => b.bulan === '2026-10').bunga_tebus).toBe(240_000);
    expect(data.total).toBe(480_000);
  });

  it('barang masuk mengikuti jumlah_bulan', async () => {
    const { data } = (await ambil('/barang-masuk?jumlah_bulan=3')).body;
    expect(data.periode).toMatchObject({ dari: '2026-08', sampai: '2026-10' });
    expect(data.total_gadai_baru).toBe(2);
  });

  it('wilayah memakai kecamatan dari alamat', async () => {
    const { data } = (await ambil('/wilayah')).body;
    expect(data.rata_menunggak_persen).toBe(100);
    expect(data.kecamatan).toEqual([]); // kedua kecamatan < 10 anggota
  });

  it('galat basis data diteruskan ke penangan galat', async () => {
    db.transaksiGadai.findMany.mockRejectedValue(new Error('koneksi putus'));
    expect((await ambil('/rfm')).status).toBe(500);
  });
});

describe('info', () => {
  it('tanpa token → 401', async () => {
    expect((await request(app).get('/api/v1/analitik/info')).status).toBe(401);
  });

  it('bulan pertama dan bulan berjalan', async () => {
    const res = await ambil('/info');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ bulan_pertama: '2026-08', bulan_berjalan: '2026-11' });
    expect(db.transaksiGadai.findFirst).not.toHaveBeenCalled();
  });

  it('basis data kosong', async () => {
    db.transaksiGadai.aggregate.mockResolvedValue({ _min: { tanggal_gadai: null } });
    expect((await ambil('/info')).body.data).toEqual({
      bulan_pertama: null,
      bulan_berjalan: '2026-11',
    });
  });

  it.each(['pengurus', 'anggota'])('peran %s → 403', async (peran) => {
    expect((await ambil('/info', peran)).status).toBe(403);
  });
});

describe('rfm/anggota', () => {
  it('tanpa token → 401', async () => {
    const res = await request(app).get('/api/v1/analitik/rfm/anggota?segmen=pasif-tinggi');
    expect(res.status).toBe(401);
    expect(db.anggota.findMany).not.toHaveBeenCalled();
  });

  it.each(['', '?segmen=tinggi', '?segmen=pasif-tinggi&bulan_akhir=2026-12'])(
    'query %s → 400',
    async (q) => {
      const res = await ambil(`/rfm/anggota${q}`);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDASI_GAGAL');
    },
  );

  it.each(['pengurus', 'anggota'])('peran %s → 403', async (peran) => {
    expect((await ambil('/rfm/anggota?segmen=pasif-tinggi', peran)).status).toBe(403);
  });

  it('daftar satu segmen, jumlah sama dengan /rfm', async () => {
    // Dua anggota: median recency & monetary jatuh di tengah keduanya.
    // Anggota 5 (gadai Agt, 12 jt) = Pasif Bernilai Tinggi; anggota 6 (Sep, 0,8 jt) = Aktif Rendah.
    const res = await ambil('/rfm/anggota?segmen=pasif-tinggi');
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({
      periode: {
        dari: '2026-10',
        sampai: '2026-10',
        batas: '2026-10-31T23:59:59+07:00',
        sementara: false,
      },
      segmen: 'Pasif Bernilai Tinggi',
      jumlah: 1,
      anggota: [
        {
          kode_anggota: 'AG-0005',
          nama: 'Siti',
          nomor_telepon: '081200000005',
          gadai_terakhir: '2026-08-03',
          hari_sejak: 89,
          jumlah_gadai: 1,
          total_pinjaman: 12_000_000,
          gadai_aktif: 0,
        },
      ],
    });
    const rfm = (await ambil('/rfm')).body.data.segmen;
    expect(rfm.find((x) => x.segmen === 'Pasif Bernilai Tinggi').anggota).toBe(1);
    expect(db.anggota.findMany.mock.calls[0][0]).toMatchObject({
      where: { transaksi: { some: { tanggal_gadai: { lt: new Date('2026-10-31T17:00:00Z') } } } },
      select: { id: true, kode_anggota: true, nama_sesuai_ktp: true, nomor_telepon: true },
    });
    expect(db.pembayaranBunga.findMany).not.toHaveBeenCalled();
  });
});

describe('rincian/:bagian', () => {
  beforeEach(() => {
    db.parameterGadai = {
      findMany: vi.fn().mockResolvedValue([{ kunci: 'batas_lelang_bulan', nilai: 4 }]),
    };
  });

  it('tanpa token → 401', async () => {
    expect((await request(app).get('/api/v1/analitik/rincian/tunggakan')).status).toBe(401);
  });

  it.each(['pengurus', 'anggota'])('peran %s → 403', async (peran) => {
    expect((await ambil('/rincian/tunggakan', peran)).status).toBe(403);
  });

  it.each([
    'barang-masuk',
    'tunggakan?per_halaman=21',
    'tunggakan?halaman=0',
    'tunggakan?tampilan=hari',
    'tunggakan?bulan_akhir=2026-12',
  ])('%s → 400', async (q) => {
    const res = await ambil(`/rincian/${q}`);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDASI_GAGAL');
  });

  it('gadai menunggak per akhir periode, satu halaman, dengan profil anggota', async () => {
    const res = await ambil('/rincian/tunggakan');
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d).toMatchObject({ jumlah: 1, halaman: 1, per_halaman: 20 });
    expect(d.ringkas).toEqual({
      gadai_aktif: 1,
      menunggak: 1,
      pokok: 800_000,
      telat_30: 0,
      telat_60: 0,
      per: '2026-10',
    });
    // TV digadai 1 Sep tanpa bayar: jatuh tempo 1 Okt, telat 30 hari per 31 Okt; lelang 1 Jan.
    expect(d.baris[0]).toMatchObject({
      kode: 'GD-2609-0001',
      jenis: 'TV',
      hari_telat: 30,
      hari_ke_lelang: 62,
      status: 'menunggak',
    });
  });

  it('filter jenis yang tidak menunggak dan halaman di luar jumlah → kosong', async () => {
    const a = (await ambil('/rincian/tunggakan?tampilan=jenis&filter=Motor')).body.data;
    expect(a.jumlah).toBe(0);
    const b = (await ambil('/rincian/tunggakan?halaman=2')).body.data;
    expect(b).toMatchObject({ jumlah: 1, halaman: 2, baris: [] });
  });

  it('rfm: baris per anggota tanpa id internal', async () => {
    const d = (await ambil('/rincian/rfm?filter=Pasif Bernilai Tinggi')).body.data;
    expect(d.jumlah).toBe(1);
    expect(d.baris[0]).toMatchObject({ nama: 'Siti', kecamatan: 'Mejayan', total_pinjaman: 12e6 });
    expect(d.baris[0].anggota).toBeUndefined();
  });

  it('pendapatan bunga per minggu, minggu terbaru dulu', async () => {
    const d = (await ambil('/rincian/pendapatan-bunga?jumlah_bulan=3')).body.data;
    expect(d.baris.map((w) => [w.bulan, w.minggu])).toEqual([
      ['2026-10', 2],
      ['2026-09', 1],
    ]);
    expect(d.ringkas.total).toBe(480_000);
  });
});
