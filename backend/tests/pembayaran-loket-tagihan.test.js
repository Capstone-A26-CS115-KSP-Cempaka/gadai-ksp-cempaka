/**
 * Tes alur baru Pembayaran & Tebus: transfer di tempat (bukti difoto pengurus, P3t → P4t) dan
 * daftar Tagihan (P1). Prisma tiruan.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  transaksiGadai: { findUnique: vi.fn(), findMany: vi.fn(), updateMany: vi.fn() },
  buktiPembayaran: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    updateMany: vi.fn(),
  },
  rekeningKoperasi: { findFirst: vi.fn() },
  berkas: { create: vi.fn(), update: vi.fn() },
  pembayaranBunga: { aggregate: vi.fn(), findFirst: vi.fn(), create: vi.fn() },
  penebusan: { findFirst: vi.fn(), create: vi.fn() },
  parameterGadai: { findMany: vi.fn() },
  jejakAudit: { create: vi.fn() },
  notifikasi: { create: vi.fn() },
  $queryRaw: vi.fn(),
  $transaction: vi.fn(),
  $executeRaw: vi.fn(), // sp_getapplock nomor kuitansi
}));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));
vi.mock('../src/modules/prediksi/prediksi.service.js', async (asli) => ({
  ...(await asli()),
  perbaruiPrediksi: vi.fn(),
}));
vi.mock('../src/modules/katalog/katalog.service.js', async (asli) => ({
  ...(await asli()),
  bacaParameter: vi.fn(async () => ({ ambang_jatuh_tempo_hari: 7, batas_lelang_bulan: 4 })),
}));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { barisTagihan } = await import('../src/modules/transaksi/transaksi.tagihan.js');

const app = createApp();
const token = (peran = 'pengurus') =>
  `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const KODE = 'GD-2611-0005';
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

// Digadai 10 Nov 2026 10.00 WIB, pinjaman Rp3.500.000, bunga 2% (Rp70.000/bulan).
const transaksi = {
  id: 99,
  kode: KODE,
  status: 'gadai_aktif',
  tanggal_gadai: new Date('2026-11-10T03:00:00Z'),
  jatuh_tempo: new Date('2026-12-10T00:00:00Z'),
  pinjaman_disetujui: 3_500_000n,
  bunga_persen: 2,
  kode_verifikasi: 'K7P2QA',
  pembayaran_bunga: [],
};
const isian = (ubah = {}) => ({
  jenis: 'bunga',
  jumlah_bulan: '1',
  rekening_tujuan_id: '1',
  nominal: '70000',
  nominal_transfer: '70000',
  tanggal_transfer: '2026-12-09',
  nama_pengirim: 'BUDI CONTOH',
  no_referensi: '2611030941',
  mutasi_dikonfirmasi: 'true',
  jam_mutasi: '09:41',
  ...ubah,
});
const kirim = (data, gambar = PNG) => {
  const r = request(app)
    .post(`/api/v1/transaksi/${KODE}/bayar-transfer`)
    .set('Authorization', token());
  for (const [k, v] of Object.entries(data)) if (v !== undefined) r.field(k, v);
  if (gambar) r.attach('gambar', gambar, { filename: 'bukti.png', contentType: 'image/png' });
  return r;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-09T02:00:00Z')); // 9 Des 09.00 WIB
  db.$transaction.mockImplementation((fn) => fn(db));
  db.transaksiGadai.findUnique.mockResolvedValue(transaksi);
  db.transaksiGadai.updateMany.mockResolvedValue({ count: 1 });
  db.buktiPembayaran.findFirst.mockResolvedValue(null);
  db.buktiPembayaran.create.mockResolvedValue({ id: 5 });
  db.buktiPembayaran.updateMany.mockResolvedValue({ count: 1 });
  db.rekeningKoperasi.findFirst.mockResolvedValue({ id: 1 });
  db.berkas.create.mockResolvedValue({ id: 12 });
  db.pembayaranBunga.aggregate.mockResolvedValue({ _max: { bulan_sampai: null } });
  db.pembayaranBunga.findFirst.mockResolvedValue(null);
  db.pembayaranBunga.create.mockResolvedValue({ id: 41 });
  db.penebusan.findFirst.mockResolvedValue(null);
  // Bukti yang baru disimpan, dibaca ulang oleh verifikasi.
  db.buktiPembayaran.findUnique.mockImplementation(async () => ({
    id: 5,
    kode: 'BP-2612-0001',
    ...db.buktiPembayaran.create.mock.calls[0][0].data,
    status: 'menunggu',
    berkas: { sha256: db.berkas.create.mock.calls[0][0].data.sha256 },
    rekening_tujuan: { nama_bank: 'Bank Contoh', nomor_rekening: '1234567890', atas_nama: 'KSP' },
    dibuat_pada: new Date(),
    transaksi: { ...transaksi, anggota: { pengguna_id: 40 } },
  }));
});
afterEach(() => vi.useRealTimers());

describe('POST /transaksi/:kode/bayar-transfer (transfer di tempat)', () => {
  it('bukti difoto di loket: disimpan sumber loket, lalu diterima → kuitansi bertanggal transfer', async () => {
    const res = await kirim(isian());
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({
      status: 'diterima',
      jenis: 'bunga',
      hasil: { kuitansi: 'KW-261209-001', nominal: 70_000, metode: 'transfer' },
    });
    expect(db.buktiPembayaran.create.mock.calls[0][0].data).toMatchObject({
      sumber: 'loket',
      nama_pengirim: 'BUDI CONTOH',
      no_referensi: '2611030941',
      nominal_tagihan_snap: 70_000n,
      nominal_transfer: 70_000n,
      status: 'menunggu',
    });
    expect(db.berkas.create.mock.calls[0][0].data.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(db.buktiPembayaran.updateMany.mock.calls[0][0].data).toMatchObject({
      status: 'diterima',
      mutasi_dikonfirmasi: true,
      jam_mutasi: '09:41',
      diverifikasi_oleh: 7,
    });
  });

  it('nominal di bukti tidak sama dengan tagihan → 409 (tolak / minta bukti ulang), tidak disimpan', async () => {
    const res = await kirim(isian({ nominal_transfer: '68000' }));
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/Rp68\.000.*Rp70\.000/);
    expect(db.berkas.create).not.toHaveBeenCalled();
  });

  it('nominal yang dilihat pengurus basi → 409', async () => {
    const res = await kirim(isian({ nominal: '60000', nominal_transfer: '70000' }));
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/Tagihan sudah berubah/);
  });

  it('bukti duplikat (hash / nominal+tanggal+ref) → 409, tidak disimpan', async () => {
    db.buktiPembayaran.findFirst
      .mockResolvedValueOnce(null) // tanpaBuktiMenunggu
      .mockResolvedValueOnce({ kode: 'BP-2611-0009' }); // cekDuplikat
    const res = await kirim(isian());
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/BP-2611-0009/);
    expect(db.berkas.create).not.toHaveBeenCalled();
  });

  it('tanpa konfirmasi mutasi / jam mutasi / gambar → 400', async () => {
    expect((await kirim(isian({ mutasi_dikonfirmasi: 'false' }))).status).toBe(400);
    expect((await kirim(isian({ jam_mutasi: undefined }))).status).toBe(400);
    expect((await kirim(isian(), null)).status).toBe(400);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it('tebus wajib checklist serah terima lengkap', async () => {
    const tebus = isian({
      jenis: 'tebus',
      jumlah_bulan: undefined,
      nominal: '3570000',
      nominal_transfer: '3570000',
      serah_terima_identitas: 'true',
      serah_terima_barang: 'true',
    });
    const res = await kirim(tebus);
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((d) => d.field)).toContain('serah_terima_kondisi');
  });

  it('transaksi Ditebus → 409; anggota → 403', async () => {
    db.transaksiGadai.findUnique.mockResolvedValue({ ...transaksi, status: 'ditebus' });
    expect((await kirim(isian())).status).toBe(409);
    const res = await request(app)
      .post(`/api/v1/transaksi/${KODE}/bayar-transfer`)
      .set('Authorization', token('anggota'));
    expect(res.status).toBe(403);
  });
});

describe('Daftar Tagihan (P1)', () => {
  const hari = new Date('2026-12-09T00:00:00Z');
  const baris = (ubah) => ({
    kode: KODE,
    nama_barang: 'Motor Honda Beat',
    anggota: { kode_anggota: 'AG-0064', nama: 'Agus Contoh' },
    pinjaman: 3_500_000,
    bunga_per_bulan: 70_000,
    bunga_persen: 2,
    tanggal_gadai: '2026-11-10',
    jatuh_tempo: '2026-12-10',
    sisa_hari: 1,
    bulan_terbayar: 0,
    bulan_tertunggak: 0,
    penanda: 'mendekati_jatuh_tempo',
    ada_bukti_menunggu: false,
    ...ubah,
  });

  it('jatuh tempo ≤ 7 hari → grup tujuh_hari, tagihan bunga bulan tertua', () => {
    expect(barisTagihan(baris(), hari, 4)).toMatchObject({
      grup: 'tujuh_hari',
      tagihan: { jenis: 'bunga', nominal: 70_000, bulan_dari: 1, bulan_sampai: 1 },
      sisa_hari_lelang: null,
    });
  });

  it('menunggak 2 bulan → perlu segera, bunga bulan 1–2', () => {
    const t = barisTagihan(baris({ penanda: 'menunggak', bulan_tertunggak: 2 }), hari, 4);
    expect(t).toMatchObject({
      grup: 'perlu_segera',
      tagihan: { jenis: 'bunga', nominal: 140_000, bulan_dari: 1, bulan_sampai: 2 },
    });
  });

  it('mendekati lelang → tagihan total tebus + sisa hari sebelum siap lelang', () => {
    // Gadai 10 Nov, belum bayar, 9 Mar 2027: bulan berjalan 4 → tebus 3.500.000 + 4 × 70.000.
    const t = barisTagihan(
      baris({ penanda: 'mendekati_lelang', bulan_tertunggak: 3 }),
      new Date('2027-03-09T00:00:00Z'),
      4,
    );
    expect(t.tagihan).toEqual({ jenis: 'tebus', nominal: 3_780_000 });
    expect(t.sisa_hari_lelang).toBe(1); // batas 10 Mar 2027
  });

  it('GET /transaksi (pengurus) → jumlah per filter + hanya yang perlu ditagih', async () => {
    db.transaksiGadai.findMany.mockResolvedValue([
      {
        kode: 'GD-2611-0005',
        nama_barang_snap: 'Motor',
        tanggal_gadai: new Date('2026-10-10T03:00:00Z'),
        jatuh_tempo: new Date('2026-11-10T00:00:00Z'),
        pinjaman_disetujui: 3_500_000n,
        bunga_per_bulan: 70_000n,
        anggota: { kode_anggota: 'AG-1', nama_sesuai_ktp: 'Agus' },
        pembayaran_bunga: [],
        _count: { bukti_pembayaran: 0 },
        prediksi_tunggakan: [],
      },
      {
        kode: 'GD-2611-0006',
        nama_barang_snap: 'Cincin',
        tanggal_gadai: new Date('2026-11-12T03:00:00Z'),
        jatuh_tempo: new Date('2026-12-12T00:00:00Z'),
        pinjaman_disetujui: 1_000_000n,
        bunga_per_bulan: 20_000n,
        anggota: { kode_anggota: 'AG-2', nama_sesuai_ktp: 'Fitri' },
        pembayaran_bunga: [],
        _count: { bukti_pembayaran: 0 },
        prediksi_tunggakan: [],
      },
      {
        kode: 'GD-2611-0007',
        nama_barang_snap: 'TV',
        tanggal_gadai: new Date('2026-12-01T03:00:00Z'),
        jatuh_tempo: new Date('2027-01-01T00:00:00Z'),
        pinjaman_disetujui: 1_000_000n,
        bunga_per_bulan: 20_000n,
        anggota: { kode_anggota: 'AG-3', nama_sesuai_ktp: 'Dedi' },
        pembayaran_bunga: [],
        _count: { bukti_pembayaran: 0 },
        prediksi_tunggakan: [],
      },
    ]);
    const res = await request(app)
      .get('/api/v1/transaksi?filter=menunggak&cari=081')
      .set('Authorization', token());
    expect(res.status).toBe(200);
    expect(res.body.jumlah).toEqual({ semua: 2, menunggak: 1, tujuh_hari: 1 });
    expect(res.body.data.map((t) => t.kode)).toEqual(['GD-2611-0005']);
    const where = db.transaksiGadai.findMany.mock.calls[0][0].where;
    expect(where.OR).toContainEqual({ anggota: { nomor_telepon: { contains: '081' } } });
  });

  it('GET /transaksi?page= → per halaman, Perlu segera dulu, jumlah tetap seluruhnya', async () => {
    const t = (kode, jatuhTempo) => ({
      kode,
      nama_barang_snap: 'Barang',
      tanggal_gadai: new Date(new Date(jatuhTempo).getTime() - 30 * 86_400_000),
      jatuh_tempo: new Date(jatuhTempo),
      pinjaman_disetujui: 1_000_000n,
      bunga_per_bulan: 20_000n,
      anggota: { kode_anggota: 'AG-1', nama_sesuai_ktp: 'Agus' },
      pembayaran_bunga: [],
      _count: { bukti_pembayaran: 0 },
      prediksi_tunggakan: [],
    });
    // Urutan dari basis data mencampur grup; daftar Tagihan mengelompokkannya.
    db.transaksiGadai.findMany.mockResolvedValue([
      t('GD-A', '2026-12-12T00:00:00Z'),
      t('GD-B', '2026-11-10T00:00:00Z'),
      t('GD-C', '2026-12-13T00:00:00Z'),
    ]);
    const res = await request(app)
      .get('/api/v1/transaksi?page=2&limit=1')
      .set('Authorization', token());
    expect(res.status).toBe(200);
    expect(res.body.jumlah).toEqual({ semua: 3, menunggak: 1, tujuh_hari: 2 });
    expect(res.body.meta).toEqual({ page: 2, limit: 1, total: 3, total_halaman: 3 });
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].grup).toBe('tujuh_hari');

    const pertama = await request(app)
      .get('/api/v1/transaksi?page=1&limit=1')
      .set('Authorization', token());
    expect(pertama.body.data.map((x) => x.kode)).toEqual(['GD-B']);

    const lebih = await request(app)
      .get('/api/v1/transaksi?page=1&limit=101')
      .set('Authorization', token());
    expect(lebih.status).toBe(400);
  });
});
