/**
 * Tes POST /api/v1/pendaftaran (FR-41, BR-10, NFR-15).
 * Penanggung jawab: Hafizh.
 *
 * Service di-mock karena penyimpanan ke basis data menunggu skema Prisma,
 * jadi tes ini memastikan validasi, pemeriksaan berkas KTP, dan format galat.
 * Semua data di sini fiktif (DATA CONTOH).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { daftarAnggota } from '../src/modules/pendaftaran/pendaftaran.service.js';

vi.mock('../src/modules/pendaftaran/pendaftaran.service.js', () => ({
  daftarAnggota: vi.fn(),
}));

const app = createApp();

// Byte awal berkas asli (tanda tangan berkas), cukup untuk lolos pemeriksaan isi.
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const EXE = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0, 0, 0, 0]); // awalan program Windows "MZ"
const PDF = Buffer.from('%PDF-1.4 contoh');

const dataValid = {
  nama_sesuai_ktp: 'Dewi Anggraini',
  nik: '3201041288030007',
  alamat: 'Jl. Melati No. 8, Mejayan',
  nomor_telepon: '0812 3456 7890',
  username: 'dewi.anggraini',
  password: 'rahasia123',
  pin: '480215',
  setuju: 'true',
};

function kirim(data = dataValid, berkas = { isi: JPG, nama: 'ktp.jpg', tipe: 'image/jpeg' }) {
  const req = request(app).post('/api/v1/pendaftaran');
  for (const [k, v] of Object.entries(data)) req.field(k, v);
  if (berkas) req.attach('ktp', berkas.isi, { filename: berkas.nama, contentType: berkas.tipe });
  return req;
}

const kolomGagal = (res) => res.body.error.details.map((d) => d.field);

beforeEach(() => {
  daftarAnggota.mockReset();
  daftarAnggota.mockResolvedValue({ kode: 'DF-2611-0001', status: 'menunggu' });
});

describe('POST /api/v1/pendaftaran', () => {
  it('201 dan meneruskan data yang sudah dibersihkan ke service', async () => {
    const res = await kirim();
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ kode: 'DF-2611-0001', status: 'menunggu' });
    const [data, ktp] = daftarAnggota.mock.calls[0];
    expect(data.nomor_telepon).toBe('081234567890'); // spasi dibuang
    expect(data.setuju).toBe(true);
    expect(ktp.mimetype).toBe('image/jpeg');
  });

  it('menerima foto KTP PNG dan nomor HP bertanda hubung', async () => {
    const res = await kirim(
      { ...dataValid, nomor_telepon: '0812-3456-789' },
      { isi: PNG, nama: 'ktp.png', tipe: 'image/png' },
    );
    expect(res.status).toBe(201);
    expect(daftarAnggota.mock.calls[0][0].nomor_telepon).toBe('08123456789');
  });

  it('menolak NIK 15 digit (kasus uji F baris 4)', async () => {
    const res = await kirim({ ...dataValid, nik: '320104128803000' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDASI_GAGAL');
    expect(res.body.error.details).toContainEqual({
      field: 'nik',
      message: 'NIK harus 16 digit angka.',
    });
    expect(daftarAnggota).not.toHaveBeenCalled();
  });

  it('menolak NIK berisi huruf', async () => {
    const res = await kirim({ ...dataValid, nik: '32010412880300AB' });
    expect(kolomGagal(res)).toContain('nik');
  });

  it.each([
    ['diawali bukan 08', '0712345678'],
    ['9 digit', '081234567'],
    ['14 digit', '08123456789012'],
  ])('menolak nomor HP %s', async (_, nomor) => {
    const res = await kirim({ ...dataValid, nomor_telepon: nomor });
    expect(res.status).toBe(400);
    expect(kolomGagal(res)).toContain('nomor_telepon');
  });

  it('menerima nomor HP 10 dan 13 digit (batas)', async () => {
    expect((await kirim({ ...dataValid, nomor_telepon: '0812345678' })).status).toBe(201);
    expect((await kirim({ ...dataValid, nomor_telepon: '0812345678901' })).status).toBe(201);
  });

  it('menolak alamat kurang dari 10 atau lebih dari 200 karakter', async () => {
    expect(kolomGagal(await kirim({ ...dataValid, alamat: 'Jl. Mawar' }))).toContain('alamat');
    expect(kolomGagal(await kirim({ ...dataValid, alamat: 'a'.repeat(201) }))).toContain('alamat');
  });

  it('melaporkan semua kolom yang salah sekaligus', async () => {
    const res = await kirim({ nik: '123', password: 'pendek', username: 'a b' });
    expect(res.status).toBe(400);
    expect(kolomGagal(res)).toEqual(
      expect.arrayContaining([
        'nama_sesuai_ktp',
        'nik',
        'alamat',
        'nomor_telepon',
        'username',
        'password',
        'setuju',
      ]),
    );
  });

  it('menolak PIN yang bukan 6 digit angka', async () => {
    expect(kolomGagal(await kirim({ ...dataValid, pin: '12345' }))).toContain('pin');
    expect(kolomGagal(await kirim({ ...dataValid, pin: '12a456' }))).toContain('pin');
  });

  it('menolak bila persetujuan tidak dicentang', async () => {
    const res = await kirim({ ...dataValid, setuju: 'false' });
    expect(kolomGagal(res)).toContain('setuju');
  });

  it('menolak bila foto KTP tidak diunggah', async () => {
    const res = await kirim(dataValid, null);
    expect(res.status).toBe(400);
    expect(res.body.error.details).toContainEqual({
      field: 'ktp',
      message: 'Foto KTP wajib diunggah.',
    });
  });

  it('menolak berkas .exe yang diganti nama .jpg (415)', async () => {
    const res = await kirim(dataValid, { isi: EXE, nama: 'ktp.jpg', tipe: 'image/jpeg' });
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('BERKAS_TIDAK_VALID');
    expect(daftarAnggota).not.toHaveBeenCalled();
  });

  it('menolak KTP berbentuk PDF (KTP hanya JPG/PNG)', async () => {
    const res = await kirim(dataValid, { isi: PDF, nama: 'ktp.pdf', tipe: 'application/pdf' });
    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('BERKAS_TIDAK_VALID');
  });

  it('menolak foto KTP lebih dari 2 MB', async () => {
    const besar = Buffer.concat([JPG, Buffer.alloc(3 * 1024 * 1024)]);
    const res = await kirim(dataValid, { isi: besar, nama: 'ktp.jpg', tipe: 'image/jpeg' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BERKAS_TIDAK_VALID');
  });

  it('meneruskan galat konflik dari service (NIK sudah terdaftar)', async () => {
    const { AppError } = await import('../src/utils/AppError.js');
    daftarAnggota.mockRejectedValue(AppError.conflict('NIK sudah terdaftar.'));
    const res = await kirim();
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('KONFLIK');
  });
});
