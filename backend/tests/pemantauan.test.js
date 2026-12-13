/** Tes halaman Pemantauan: penanda jatuh tempo, tunggakan, lelang (FR-18, BR-04). Prisma tiruan. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  transaksiGadai: { findMany: vi.fn(), findUnique: vi.fn() },
  parameterGadai: { findMany: vi.fn() },
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { penanda } = await import('../src/modules/pemantauan/pemantauan.service.js');

const app = createApp();
const token = (peran) =>
  `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const ambil = (q = '', peran = 'pengurus') =>
  request(app).get(`/api/v1/pemantauan${q}`).set('Authorization', token(peran));

// Gadai 10 Nov 2026 10.00 WIB; jatuh tempo mengikuti bulan terbayar.
const gadai = (kode, jatuhTempo, terbayar = 0, ubah = {}) => ({
  kode,
  jenis_barang_id: 1,
  nama_barang_snap: 'Laptop Asus',
  tanggal_gadai: new Date('2026-11-10T03:00:00Z'),
  jatuh_tempo: new Date(`${jatuhTempo}T00:00:00Z`),
  pinjaman_disetujui: 3_500_000n,
  bunga_per_bulan: 70_000n,
  anggota: { kode_anggota: 'AG-0001', nama_sesuai_ktp: 'Budi Contoh' },
  pembayaran_bunga: terbayar ? [{ bulan_sampai: terbayar }] : [],
  _count: { bukti_pembayaran: 0 },
  ...ubah,
});

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2027-03-11T02:00:00Z')); // 11 Mar 2027 09.00 WIB
  db.parameterGadai.findMany.mockResolvedValue([
    { kunci: 'ambang_jatuh_tempo_hari', nilai: '7' },
    { kunci: 'batas_lelang_bulan', nilai: '4' },
  ]);
  db.transaksiGadai.findMany.mockResolvedValue([
    gadai('GD-A-NORMAL', '2027-04-10', 4), // terbayar s.d. bulan 4, sisa 30 hari
    gadai('GD-B-DEKAT', '2027-03-15', 3, {
      tanggal_gadai: new Date('2026-11-15T03:00:00Z'),
    }), // gadai 15 Nov, sisa 4 hari
    gadai('GD-C-TUNGGAK', '2027-02-10', 2), // jatuh tempo 10 Feb & 10 Mar lewat → 2 bulan
    gadai('GD-D-HAMPIR', '2027-01-10', 1), // 3 bulan → mendekati lelang
    gadai('GD-E-LELANG', '2026-12-10', 0, { jenis_barang_id: 2 }), // 4 bulan → siap lelang
  ]);
});
afterEach(() => vi.useRealTimers());

describe('penanda', () => {
  const p = { ambang: 7, batasLelang: 4 };
  it.each([
    [0, 8, null],
    [0, 7, 'mendekati_jatuh_tempo'],
    [0, 0, 'mendekati_jatuh_tempo'],
    [1, -1, 'menunggak'],
    [2, -30, 'menunggak'],
    [3, -60, 'mendekati_lelang'],
    [4, -90, 'siap_lelang'],
    [6, -150, 'siap_lelang'],
  ])('tertunggak %i, sisa %i hari → %s', (t, s, hasil) => expect(penanda(t, s, p)).toBe(hasil));

  it('BR-25: ada bukti menunggu → paling tinggi mendekati lelang', () => {
    expect(penanda(4, -90, p, true)).toBe('mendekati_lelang');
    expect(penanda(1, -1, p, true)).toBe('menunggak');
  });
});

describe('GET /pemantauan', () => {
  it('urut paling parah dulu, ringkasan per penanda, prediksi belum tersedia', async () => {
    const res = await ambil();
    expect(res.status).toBe(200);
    expect(res.body.ringkasan).toEqual({
      siap_lelang: 1,
      mendekati_lelang: 1,
      menunggak: 1,
      mendekati_jatuh_tempo: 1,
      total_aktif: 5,
      risiko: { tinggi: 0, sedang: 0, rendah: 0, belum_ada: 5 },
    });
    expect(res.body.data.map((t) => [t.kode, t.penanda, t.bulan_tertunggak, t.sisa_hari])).toEqual([
      ['GD-E-LELANG', 'siap_lelang', 4, -91],
      ['GD-D-HAMPIR', 'mendekati_lelang', 3, -60],
      ['GD-C-TUNGGAK', 'menunggak', 2, -29],
      ['GD-B-DEKAT', 'mendekati_jatuh_tempo', 0, 4],
      ['GD-A-NORMAL', null, 0, 30],
    ]);
    expect(res.body.data[0]).toMatchObject({
      pinjaman: 3_500_000,
      jatuh_tempo: '2026-12-10',
      anggota: { kode_anggota: 'AG-0001', nama: 'Budi Contoh' },
      prediksi: null,
    });
    expect(db.transaksiGadai.findMany.mock.calls[0][0].where).toEqual({ status: 'gadai_aktif' });
  });

  it('BR-25: siap lelang dengan bukti menunggu → mendekati lelang + tanda bukti', async () => {
    db.transaksiGadai.findMany.mockResolvedValue([
      gadai('GD-E-LELANG', '2026-12-10', 0, { _count: { bukti_pembayaran: 1 } }),
    ]);
    const res = await ambil();
    expect(res.body.data[0]).toMatchObject({
      penanda: 'mendekati_lelang',
      bulan_tertunggak: 4,
      ada_bukti_menunggu: true,
    });
    expect(res.body.ringkasan.siap_lelang).toBe(0);
    expect(db.transaksiGadai.findMany.mock.calls[0][0].select._count).toEqual({
      select: { bukti_pembayaran: { where: { status: 'menunggu' } } },
    });
  });

  it('saring penanda: data tersaring, ringkasan tetap semua', async () => {
    const res = await ambil('?penanda=menunggak');
    expect(res.body.data.map((t) => t.kode)).toEqual(['GD-C-TUNGGAK']);
    expect(res.body.ringkasan.total_aktif).toBe(5);
  });

  it('FR-11: saring jenis barang & rentang jatuh tempo; ringkasan tetap semua', async () => {
    const jenis = await ambil('?jenis_barang_id=2');
    expect(jenis.body.data.map((t) => t.kode)).toEqual(['GD-E-LELANG']);
    expect(jenis.body.ringkasan.total_aktif).toBe(5);
    const tempo = await ambil('?jatuh_tempo_dari=2027-01-10&jatuh_tempo_sampai=2027-03-15');
    expect(tempo.body.data.map((t) => t.kode).sort()).toEqual([
      'GD-B-DEKAT',
      'GD-C-TUNGGAK',
      'GD-D-HAMPIR',
    ]);
    expect((await ambil('?jatuh_tempo_dari=10-01-2027')).status).toBe(400);
  });

  it('cari: kode, barang, nama anggota, atau no. HP', async () => {
    await ambil('?cari=%20budi%20');
    expect(db.transaksiGadai.findMany.mock.calls[0][0].where).toEqual({
      status: 'gadai_aktif',
      OR: [
        { kode: { contains: 'budi' } },
        { nama_barang_snap: { contains: 'budi' } },
        { anggota: { nama_sesuai_ktp: { contains: 'budi' } } },
        { anggota: { kode_anggota: { contains: 'budi' } } },
        { anggota: { nomor_telepon: { contains: 'budi' } } },
      ],
    });
  });

  it('cari % atau _ dicari apa adanya, bukan wildcard', async () => {
    await ambil('?cari=50%25_a');
    expect(db.transaksiGadai.findMany.mock.calls[0][0].where.OR[0]).toEqual({
      kode: { contains: '50[%][_]a' },
    });
  });

  it('FR-19: prediksi terbaru tampil, ringkasan per risiko, saring risiko', async () => {
    const prediksi = (label, p, jt) => [
      {
        label_risiko: label,
        probabilitas_menunggak: { toString: () => String(p), valueOf: () => p }, // Prisma Decimal
        alasan: 'Tunggakan 1 bulan · telat 5 dari 12',
        jatuh_tempo_target: new Date(`${jt}T00:00:00Z`),
        dibuat_pada: new Date('2027-03-10T17:30:05Z'),
      },
    ];
    db.transaksiGadai.findMany.mockResolvedValue([
      gadai('GD-A-NORMAL', '2027-04-10', 4, {
        prediksi_tunggakan: prediksi('rendah', 0.041, '2027-04-10'),
      }),
      gadai('GD-C-TUNGGAK', '2027-02-10', 2, {
        prediksi_tunggakan: prediksi('tinggi', 0.734, '2027-03-10'),
      }),
      gadai('GD-E-LELANG', '2026-12-10', 0, { prediksi_tunggakan: [] }),
    ]);
    const res = await ambil();
    expect(res.body.ringkasan.risiko).toEqual({ tinggi: 1, sedang: 0, rendah: 1, belum_ada: 1 });
    const per = Object.fromEntries(res.body.data.map((t) => [t.kode, t.prediksi]));
    expect(per['GD-C-TUNGGAK']).toEqual({
      label_risiko: 'tinggi',
      probabilitas_menunggak: 0.734,
      alasan: 'Tunggakan 1 bulan · telat 5 dari 12',
      jatuh_tempo_target: '2027-03-10',
      diperbarui_pada: '2027-03-10T17:30:05.000Z',
    });
    expect(per['GD-E-LELANG']).toBeNull();
    // hanya prediksi yang jatuh tempo targetnya belum lewat (11 Mar WIB), periode terbaru
    expect(db.transaksiGadai.findMany.mock.calls[0][0].select.prediksi_tunggakan).toMatchObject({
      where: { jatuh_tempo_target: { gte: new Date('2027-03-11T00:00:00Z') } },
      orderBy: { periode: 'desc' },
      take: 1,
    });

    const tinggi = await ambil('?risiko=tinggi');
    expect(tinggi.body.data.map((t) => t.kode)).toEqual(['GD-C-TUNGGAK']);
    expect(tinggi.body.ringkasan.total_aktif).toBe(3);
    const belum = await ambil('?risiko=belum_ada');
    expect(belum.body.data.map((t) => t.kode)).toEqual(['GD-E-LELANG']);
    expect((await ambil('?risiko=parah')).status).toBe(400);
  });

  it('penanda tidak dikenal → 400; pemilik boleh; anggota → 403; tanpa token → 401', async () => {
    expect((await ambil('?penanda=normal')).status).toBe(400);
    expect((await ambil('', 'pemilik')).status).toBe(200);
    expect((await ambil('', 'anggota')).status).toBe(403);
    expect((await request(app).get('/api/v1/pemantauan')).status).toBe(401);
  });
});

describe('GET /pemantauan/:kode/kontak', () => {
  const kontak = (kode, peran = 'pengurus') =>
    request(app).get(`/api/v1/pemantauan/${kode}/kontak`).set('Authorization', token(peran));

  it('pengurus: nama, kode, nomor HP, alamat anggota pemilik gadai; tidak di-cache', async () => {
    db.transaksiGadai.findUnique.mockResolvedValue({
      kode: 'GD-2606-0041',
      anggota: {
        id: 87,
        kode_anggota: 'AG-0087',
        nama_sesuai_ktp: 'Siti Rahayu',
        nomor_telepon: '081234567890',
        alamat: 'Jl. Melati No. 12, Sukamaju',
      },
    });
    const res = await kontak('GD-2606-0041');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      data: {
        kode: 'GD-2606-0041',
        anggota: {
          id: 87,
          kode_anggota: 'AG-0087',
          nama: 'Siti Rahayu',
          nomor_telepon: '081234567890',
          alamat: 'Jl. Melati No. 12, Sukamaju',
        },
      },
    });
    expect(res.headers['cache-control']).toBe('no-store, private');
    const q = db.transaksiGadai.findUnique.mock.calls[0][0];
    expect(q.where).toEqual({ kode: 'GD-2606-0041' });
    // NIK (hmac/tersamar) dan berkas KTP tidak pernah diambil
    expect(Object.keys(q.select.anggota.select).sort()).toEqual(
      ['alamat', 'id', 'kode_anggota', 'nama_sesuai_ktp', 'nomor_telepon'].sort(),
    );
  });

  it('gadai tidak ada → 404; kode salah → 400 tanpa query', async () => {
    db.transaksiGadai.findUnique.mockResolvedValue(null);
    expect((await kontak('GD-2606-9999')).status).toBe(404);
    const salah = await kontak('GD-ABC');
    expect(salah.status).toBe(400);
    expect(db.transaksiGadai.findUnique).toHaveBeenCalledTimes(1);
  });

  it('PRD 2.1: pemilik & anggota → 403, tanpa token → 401, data tidak dibaca', async () => {
    expect((await kontak('GD-2606-0041', 'pemilik')).status).toBe(403);
    expect((await kontak('GD-2606-0041', 'anggota')).status).toBe(403);
    expect((await request(app).get('/api/v1/pemantauan/GD-2606-0041/kontak')).status).toBe(401);
    expect(db.transaksiGadai.findUnique).not.toHaveBeenCalled();
  });
});
