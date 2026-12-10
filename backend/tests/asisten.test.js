/** Tes asisten anggota (FR-26, FR-27, FR-29). Prisma, ai-service, dan data gadai tiruan. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';

const db = vi.hoisted(() => ({
  anggota: { findUnique: vi.fn() },
  pengajuanGadai: { findMany: vi.fn() },
  percakapanAsisten: { create: vi.fn(), findFirst: vi.fn() },
  $transaction: vi.fn(),
}));
const ai = vi.hoisted(() => ({ callAiService: vi.fn() }));
const esk = vi.hoisted(() => ({ bukaSesi: vi.fn() }));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));
vi.mock('../src/lib/aiClient.js', () => ai);
vi.mock('../src/modules/eskalasi/eskalasi.service.js', async (asli) => ({
  ...(await asli()),
  bukaSesi: esk.bukaSesi,
}));
vi.mock('../src/modules/pengajuan/pengajuan.kedaluwarsa.js', async (asli) => ({
  ...(await asli()),
  tandaiKedaluwarsa: async () => {},
}));
vi.mock('../src/modules/transaksi/transaksi.anggota.js', async (asli) => ({
  ...(await asli()),
  daftarGadaiSaya: async () => ({
    transaksi: [
      {
        kode: 'GD-2611-0005',
        nama_barang: 'Laptop Asus VivoBook 14',
        status: 'gadai_aktif',
        pinjaman: 4_000_000,
        bunga_per_bulan: 80_000,
        jatuh_tempo: '2026-12-10',
        bulan_belum_dibayar: 1,
        tagihan_bunga: 80_000,
        biaya_tebus: 4_080_000,
        bukti_menunggu: false,
      },
      { kode: 'GD-2601-0001', nama_barang: 'TV', status: 'ditebus' },
    ],
  }),
}));

const { createApp } = await import('../src/app.js');
const { env } = await import('../src/config/env.js');
const { intentResmi, JAWABAN_SIBUK } = await import('../src/modules/asisten/asisten.service.js');

const app = createApp();
const SESI = '3f2b8c1e-4d5a-4b6c-8e7f-9a0b1c2d3e4f';
const token = (peran = 'anggota') =>
  `Bearer ${jwt.sign({ id: 7, peran, status_akun: 'aktif' }, env.jwtSecret)}`;
const chat = (body, peran) =>
  request(app).post('/api/v1/asisten/chat').set('Authorization', token(peran)).send(body);
const teruskan = (body) =>
  request(app).post('/api/v1/asisten/teruskan').set('Authorization', token()).send(body);

beforeEach(() => {
  vi.clearAllMocks();
  // requireActiveMember dan tanyaAsisten sama-sama membaca anggota dari pengguna di token.
  db.anggota.findUnique.mockResolvedValue({ id: 42, status_akun: 'aktif' });
  db.pengajuanGadai.findMany.mockResolvedValue([
    {
      kode: 'PG-2611-0009',
      nama_barang_snap: 'Smartphone Samsung Galaxy A12',
      status: 'diterima',
      batas_kedatangan: new Date('2026-12-01T16:59:59Z'),
    },
  ]);
  db.percakapanAsisten.create.mockResolvedValue({ id: 900 });
  db.$transaction.mockImplementation((fn) => fn(db));
});

describe('POST /asisten/chat', () => {
  it('hanya anggota aktif; pengurus 403, tanpa token 401, anggota menunggu 403', async () => {
    expect((await chat({ sesi_id: SESI, pesan: 'halo' }, 'pengurus')).status).toBe(403);
    expect((await request(app).post('/api/v1/asisten/chat').send({})).status).toBe(401);
    db.anggota.findUnique.mockResolvedValueOnce({ status_akun: 'menunggu' });
    expect((await chat({ sesi_id: SESI, pesan: 'halo' })).status).toBe(403);
    expect(ai.callAiService).not.toHaveBeenCalled();
  });

  it('menolak sesi bukan UUID, pesan kosong, dan pesan lebih dari 500 karakter', async () => {
    expect((await chat({ sesi_id: 'abc', pesan: 'halo' })).status).toBe(400);
    expect((await chat({ sesi_id: SESI, pesan: '   ' })).status).toBe(400);
    expect((await chat({ sesi_id: SESI, pesan: 'x'.repeat(501) })).status).toBe(400);
    expect(ai.callAiService).not.toHaveBeenCalled();
  });

  it('NIK disamarkan sebelum ke ai-service, riwayat per anggota+sesi, konteks tanpa data pribadi', async () => {
    ai.callAiService.mockResolvedValue({
      status: 'success',
      intent: 'status_transaksi',
      source: 'transaction_db_gemini',
      reply: 'Gadai GD-2611-0005 jatuh tempo 10 Desember 2026.',
    });
    const res = await chat({
      sesi_id: SESI,
      pesan: 'NIK saya 3519 1234 5678 9012, kapan jatuh tempo?',
    });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      percakapan_id: 900,
      jawaban: 'Gadai GD-2611-0005 jatuh tempo 10 Desember 2026.',
      intent: 'status_transaksi',
      sumber: [],
      fallback: false,
    });
    const [jalur, kirim] = ai.callAiService.mock.calls[0];
    expect(jalur).toBe('/api/v1/assistant/chat');
    expect(kirim.message).toBe('NIK saya [nomor disamarkan], kapan jatuh tempo?');
    expect(kirim.user_id).toBe(`ag42-${SESI}`);
    expect(kirim.transaction_context).toContain('GD-2611-0005');
    expect(kirim.transaction_context).toContain('biaya tebus hari ini Rp4.080.000');
    expect(kirim.transaction_context).toContain('PG-2611-0009');
    expect(kirim.transaction_context).not.toContain('GD-2601-0001'); // sudah ditebus
    const simpan = db.percakapanAsisten.create.mock.calls[0][0].data;
    expect(simpan).toMatchObject({
      sesi_id: SESI,
      anggota_id: 42,
      status: 'ok',
      intent: 'status_transaksi',
    });
    expect(simpan.pertanyaan).not.toMatch(/\d{4} \d{4}/);
  });

  it('konteks transaksi gagal dibaca: tetap 200, ai-service dipanggil dengan konteks kosong', async () => {
    db.pengajuanGadai.findMany.mockRejectedValueOnce(new Error('galat DB'));
    vi.spyOn(console, 'error').mockImplementationOnce(() => {});
    ai.callAiService.mockResolvedValueOnce({ intent: 'cara_tebus', reply: 'Datang ke kantor.' });
    const res = await chat({ sesi_id: SESI, pesan: 'cara tebus?' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ jawaban: 'Datang ke kantor.', fallback: false });
    expect(ai.callAiService.mock.calls[0][1].transaction_context).toBeNull();
  });

  it('ai-service mati atau balasan rusak: 503 jawaban sibuk, percakapan dicatat fallback', async () => {
    for (const balasan of [null, {}, { reply: '   ' }]) {
      ai.callAiService.mockResolvedValueOnce(balasan);
      const res = await chat({ sesi_id: SESI, pesan: 'halo' });
      expect(res.status).toBe(503);
      expect(res.body.error).toMatchObject({ code: 'LAYANAN_AI_GAGAL', message: JAWABAN_SIBUK });
    }
    expect(db.percakapanAsisten.create).toHaveBeenCalledTimes(3);
    expect(db.percakapanAsisten.create.mock.calls[0][0].data).toMatchObject({
      pertanyaan: 'halo',
      jawaban: JAWABAN_SIBUK,
      status: 'fallback',
    });
  });

  it('gagal mencatat fallback tetap 503 (tidak jadi 500)', async () => {
    ai.callAiService.mockResolvedValueOnce(null);
    db.percakapanAsisten.create.mockRejectedValueOnce(new Error('DB putus'));
    const res = await chat({ sesi_id: SESI, pesan: 'halo' });
    expect(res.status).toBe(503);
  });

  it('2 foto lampiran: dikirim ke /chat/image sebagai file & file_2, yang disimpan hanya tandanya', async () => {
    ai.callAiService.mockResolvedValueOnce({ intent: 'jenis_barang', reply: 'Bisa digadaikan.' });
    const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
    const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 9]);
    const res = await request(app)
      .post('/api/v1/asisten/chat')
      .set('Authorization', token())
      .field('sesi_id', SESI)
      .field('pesan', 'barang ini bisa digadai?')
      .attach('foto', jpg, { filename: 'depan.jpg', contentType: 'image/jpeg' })
      .attach('foto', png, { filename: 'belakang.png', contentType: 'image/png' });
    expect(res.status).toBe(200);
    const [jalur, fd] = ai.callAiService.mock.calls[0];
    expect(jalur).toBe('/api/v1/assistant/chat/image');
    expect(fd.get('message')).toBe('barang ini bisa digadai?');
    expect(fd.get('user_id')).toMatch(/^ag\d+-/);
    expect(fd.get('file').type).toBe('image/jpeg');
    expect(Buffer.from(await fd.get('file').arrayBuffer())).toEqual(jpg);
    expect(fd.get('file_2').type).toBe('image/png');
    expect(Buffer.from(await fd.get('file_2').arrayBuffer())).toEqual(png);
    const simpan = db.percakapanAsisten.create.mock.calls[0][0].data;
    expect(simpan.pertanyaan).toBe('barang ini bisa digadai?\n[foto terlampir]');
  });

  it('tanpa foto tetap ke /chat (JSON)', async () => {
    ai.callAiService.mockResolvedValueOnce({ intent: 'cara_tebus', reply: 'Datang ke kantor.' });
    await chat({ sesi_id: SESI, pesan: 'cara tebus?' });
    expect(ai.callAiService.mock.calls[0][0]).toBe('/api/v1/assistant/chat');
    expect(ai.callAiService.mock.calls[0][1]).not.toBeInstanceOf(FormData);
  });

  it('foto palsu 415, foto > 2 MB 400, lebih dari 2 foto 400; ai-service tidak dipanggil', async () => {
    const kirimFoto = (isi, nama, jumlah = 1) => {
      const req = request(app)
        .post('/api/v1/asisten/chat')
        .set('Authorization', token())
        .field('sesi_id', SESI)
        .field('pesan', 'ini apa?');
      for (let i = 0; i < jumlah; i++) {
        req.attach('foto', isi, { filename: `${i}-${nama}`, contentType: 'image/jpeg' });
      }
      return req;
    };
    expect((await kirimFoto(Buffer.from('MZ program'), 'virus.jpg')).status).toBe(415);
    const besar = Buffer.alloc(2 * 1024 * 1024 + 1, 0xff);
    expect((await kirimFoto(besar, 'besar.jpg')).status).toBe(400);
    const tiga = await kirimFoto(Buffer.from([0xff, 0xd8, 0xff, 1]), 'a.jpg', 3);
    expect(tiga.status).toBe(400);
    expect(tiga.body.error).toMatchObject({
      code: 'BERKAS_TIDAK_VALID',
      message: 'Maksimal 2 foto sekali kirim.',
      details: [{ field: 'foto', message: 'Maksimal 2 foto sekali kirim.' }],
    });
    // PDF asli (byte %PDF) ditolak walau dikirim sebagai image/jpeg; .exe dengan tipe asli ditolak filter.
    const pdf = await kirimFoto(Buffer.from('%PDF-1.4 isi'), 'surat.jpg');
    expect(pdf.status).toBe(415);
    expect(pdf.body.error).toMatchObject({
      code: 'BERKAS_TIDAK_VALID',
      message: 'Foto harus JPG atau PNG.',
    });
    const exe = await request(app)
      .post('/api/v1/asisten/chat')
      .set('Authorization', token())
      .field('sesi_id', SESI)
      .field('pesan', 'ini apa?')
      .attach('foto', Buffer.from('MZ'), {
        filename: 'a.exe',
        contentType: 'application/x-msdownload',
      });
    expect(exe.status).toBe(415);
    expect(exe.body.error).toMatchObject({
      code: 'BERKAS_TIDAK_VALID',
      message: 'Foto harus JPG atau PNG.',
    });
    const pdfAsli = await request(app)
      .post('/api/v1/asisten/chat')
      .set('Authorization', token())
      .field('sesi_id', SESI)
      .field('pesan', 'ini apa?')
      .attach('foto', Buffer.from('%PDF-1.4'), {
        filename: 'a.pdf',
        contentType: 'application/pdf',
      });
    expect(pdfAsli.status).toBe(415);
    expect(ai.callAiService).not.toHaveBeenCalled();
  });

  it('intent di luar daftar tabel dipetakan', () => {
    expect(intentResmi('cara_tebus')).toBe('cara_tebus');
    expect(intentResmi('keluhan_followup')).toBe('keluhan');
    expect(intentResmi('invalid_input')).toBe('di_luar_konteks');
    expect(intentResmi(undefined)).toBe('di_luar_konteks');
  });
});

describe('POST /asisten/teruskan', () => {
  beforeEach(() => {
    db.anggota.findUnique.mockResolvedValue({ id: 42, pengguna_id: 7, status_akun: 'aktif' });
    esk.bukaSesi.mockResolvedValue({ id: 31, status: 'menunggu' });
  });

  it('dari jawaban asisten: pertanyaannya menjadi pesan pertama (intent apa pun)', async () => {
    db.percakapanAsisten.findFirst.mockResolvedValue({
      id: 900,
      pertanyaan: 'Antrean lama sekali',
    });
    const res = await teruskan({ percakapan_id: 900 });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ id: 31, status: 'menunggu' });
    expect(db.percakapanAsisten.findFirst.mock.calls[0][0].where).toEqual({
      id: 900,
      anggota_id: 42,
    });
    expect(esk.bukaSesi).toHaveBeenCalledWith(
      { id: 42, pengguna_id: 7, status_akun: 'aktif' },
      { percakapanId: 900, isi: 'Antrean lama sekali' },
    );
  });

  it('tanpa percakapan (asisten sibuk / tombol umum): pakai pesan anggota', async () => {
    const res = await teruskan({ pesan: '  Saya mau tanya langsung  ' });
    expect(res.status).toBe(200);
    expect(esk.bukaSesi.mock.calls[0][1]).toEqual({
      percakapanId: null,
      isi: 'Saya mau tanya langsung',
    });
  });

  it('percakapan orang lain → 404; body kosong atau id tidak valid → 400', async () => {
    db.percakapanAsisten.findFirst.mockResolvedValue(null);
    expect((await teruskan({ percakapan_id: 901 })).status).toBe(404);
    expect((await teruskan({})).status).toBe(400);
    expect((await teruskan({ percakapan_id: 'x' })).status).toBe(400);
    expect(esk.bukaSesi).not.toHaveBeenCalled();
  });
});
