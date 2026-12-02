/** Tes surat gadai & kuitansi siap cetak (FR-17). Prisma tiruan. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({ transaksiGadai: { findUnique: vi.fn() } }));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');

const app = createApp();
const KODE = 'GD-2611-0005';
const token = (peran, id = 3) =>
  `Bearer ${jwt.sign({ id, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const ambil = (jenis, peran = 'anggota', id) =>
  request(app)
    .get(`/api/v1/transaksi/${KODE}/dokumen/${jenis}`)
    .set('Authorization', token(peran, id));

// Gadai 10 Nov 2026 milik pengguna 3; bulan 1–2 dibayar, bulan 3 dibatalkan.
const gadai = {
  id: 99,
  kode: KODE,
  status: 'gadai_aktif',
  nama_barang_snap: 'Laptop Asus VivoBook 14',
  deskripsi: 'Baret <script>alert(1)</script> & "mulus"',
  lokasi_barang: 'RAK-A1',
  jumlah: '2.5',
  pinjaman_disetujui: 3_500_000n,
  bunga_persen: '2',
  bunga_per_bulan: 70_000n,
  tanggal_gadai: new Date('2026-11-10T03:00:00Z'),
  jatuh_tempo: new Date('2027-01-10T00:00:00Z'),
  tanggal_tebus: null,
  metode_tebus: null,
  pokok_tebus: null,
  bunga_tebus: null,
  kode_verifikasi: 'K7P2QA',
  jenis_barang: { nama: 'Laptop', satuan: 'unit' },
  anggota: { pengguna_id: 3, kode_anggota: 'AG-0001', nama_sesuai_ktp: 'Budi Contoh' },
  pembayaran_bunga: [
    {
      id: 22,
      kode_kuitansi: 'KW-270105-001',
      tanggal_bayar: new Date('2027-01-05T03:00:00Z'),
      bulan_dari: 3,
      bulan_sampai: 3,
      nominal: 70_000n,
      metode: 'tunai',
      status: 'batal',
      alasan_batal: 'Salah pilih bulan',
      pencatat: { username: 'pengurus01' },
    },
    {
      id: 21,
      kode_kuitansi: 'KW-261210-002',
      tanggal_bayar: new Date('2026-12-10T05:30:00Z'),
      bulan_dari: 1,
      bulan_sampai: 2,
      nominal: 140_000n,
      metode: 'transfer',
      status: 'valid',
      alasan_batal: null,
      pencatat: { username: 'pengurus01' },
    },
  ],
  bukti_pembayaran: [],
};
const ditebus = {
  ...gadai,
  status: 'ditebus',
  tanggal_tebus: new Date('2027-01-08T02:00:00Z'),
  metode_tebus: 'tunai',
  pokok_tebus: 3_500_000n,
  bunga_tebus: 70_000n,
};

beforeEach(() => {
  vi.clearAllMocks();
  db.transaksiGadai.findUnique.mockResolvedValue(gadai);
});

describe('GET /transaksi/:kode/dokumen/:jenis', () => {
  it('surat gadai: HTML berisi data gadai tanpa label contoh, tanpa cache', async () => {
    const res = await ambil('surat-gadai');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^text\/html/);
    expect(res.headers['cache-control']).toBe('no-store');
    for (const isi of [
      'GADAI AKTIF',
      KODE,
      'K7P2QA',
      '10 November 2026',
      'Budi Contoh · AG-0001',
      'Laptop Asus VivoBook 14 (Laptop)',
      '2,5 unit',
      'Rp 3.500.000',
      'Bunga per bulan (2%)',
      'Rp 70.000',
      '10 Desember 2026', // jatuh tempo pertama, bukan jatuh tempo berjalan
    ])
      expect(res.text).toContain(isi);
    expect(res.text).not.toContain('DATA CONTOH');
    expect(res.text).not.toContain('RAK-A1'); // lokasi simpan hanya untuk pengurus
  });

  it('isian anggota tidak bisa menjadi HTML atau skrip', async () => {
    const { text } = await ambil('surat-gadai');
    expect(text).not.toContain('<script');
    expect(text).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;mulus&quot;');
  });

  it('kuitansi bayar dipilih lewat nomornya', async () => {
    const { status, text } = await ambil('kuitansi-bayar?kuitansi=KW-261210-002');
    expect(status).toBe(200);
    for (const isi of [
      'LUNAS',
      'KW-261210-002',
      'K7P2QA',
      '10 Desember 2026, 12.30 WIB',
      'Bunga bulan 1–2',
      'Rp 140.000',
      'Transfer',
    ])
      expect(text).toContain(isi);
    expect(text).not.toContain('KW-270105-001');
  });

  it('kuitansi yang dibatalkan bertanda DIBATALKAN + alasan', async () => {
    const { text } = await ambil('kuitansi-bayar?kuitansi=KW-270105-001');
    expect(text).toContain('DIBATALKAN');
    expect(text).toContain('Salah pilih bulan');
    expect(text).not.toContain('LUNAS');
  });

  it('kuitansi bayar tanpa nomor → 400; nomor gadai lain → 404; format salah → 400', async () => {
    const kosong = await ambil('kuitansi-bayar');
    expect(kosong.status).toBe(400);
    expect(kosong.body.error.details[0].field).toBe('kuitansi');
    expect((await ambil('kuitansi-bayar?kuitansi=KW-261210-999')).status).toBe(404);
    expect((await ambil('kuitansi-bayar?kuitansi=<b>')).status).toBe(400);
  });

  it('kuitansi tebus setelah ditebus; sebelum ditebus → 409', async () => {
    expect((await ambil('kuitansi-tebus')).status).toBe(409);
    db.transaksiGadai.findUnique.mockResolvedValue(ditebus);
    const { text } = await ambil('kuitansi-tebus');
    for (const isi of ['Kuitansi Penebusan', 'K7P2QA', 'Rp 3.570.000', '8 Januari 2027', 'Tunai'])
      expect(text).toContain(isi);
    expect((await ambil('surat-gadai')).text).toContain('DITEBUS');
  });

  it('anggota lain → 404 seperti gadai yang tidak ada; pengurus boleh; pemilik → 403; tanpa token → 401', async () => {
    const lain = await ambil('surat-gadai', 'anggota', 4);
    expect(lain.status).toBe(404);
    expect(lain.body.error.message).toBe('Transaksi tidak ditemukan.');
    expect(lain.text).not.toContain('Budi');
    expect(db.transaksiGadai.findUnique).toHaveBeenCalledTimes(1); // isi tidak ikut dibaca
    expect((await ambil('surat-gadai', 'pengurus', 7)).status).toBe(200);
    expect((await ambil('surat-gadai', 'pemilik', 8)).status).toBe(403);
    expect((await request(app).get(`/api/v1/transaksi/${KODE}/dokumen/surat-gadai`)).status).toBe(
      401,
    );
  });

  it('gadai tidak ada → 404; jenis tidak dikenal → 400', async () => {
    expect((await ambil('ktp')).status).toBe(400);
    db.transaksiGadai.findUnique.mockResolvedValue(null);
    expect((await ambil('surat-gadai')).status).toBe(404);
  });
});
