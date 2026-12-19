/**
 * Tes logika penyimpanan pendaftaran (FR-41, FR-43) dan nomor dokumen DF-YYMM-NNNN.
 * Penanggung jawab: Hafizh.
 *
 * Prisma diganti tiruan karena CI tidak punya basis data; yang dicek adalah
 * isi yang dikirim ke basis data dan galat yang dilempar. Semua data fiktif.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import bcrypt from 'bcrypt';
import { awalanKode, kodeBerikutnya } from '../src/utils/kodeDokumen.js';
import { decryptBuffer } from '../src/utils/crypto.js';

const tx = {
  pengguna: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
  anggota: { findUnique: vi.fn(), findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
  berkas: { create: vi.fn(), update: vi.fn() },
};

vi.mock('../src/lib/prisma.js', () => ({
  prisma: { $transaction: (fn) => fn(tx) },
}));

const { daftarAnggota, samarkanNik } =
  await import('../src/modules/pendaftaran/pendaftaran.service.js');

const data = {
  nama_sesuai_ktp: 'Dewi Anggraini',
  nik: '3201041288030007',
  alamat: 'Jl. Melati No. 8, Mejayan',
  nomor_telepon: '081234567890',
  username: 'dewi.anggraini',
  password: 'rahasia123',
  pin: '480215',
  setuju: true,
};
const isiKtp = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]);
const ktp = { buffer: isiKtp, size: isiKtp.length };

beforeEach(() => {
  vi.clearAllMocks();
  tx.pengguna.findUnique.mockResolvedValue(null);
  tx.anggota.findUnique.mockResolvedValue(null);
  tx.anggota.findFirst.mockResolvedValue(null);
  tx.pengguna.create.mockResolvedValue({ id: 11 });
  tx.berkas.create.mockResolvedValue({ id: 21 });
  tx.anggota.create.mockResolvedValue({ id: 31 });
  tx.pengguna.update.mockResolvedValue({ id: 12 });
  tx.anggota.update.mockResolvedValue({ id: 32 });
});

describe('kode dokumen', () => {
  it('awalan memakai bulan WIB (31 Okt 18.00 UTC = 1 Nov WIB)', () => {
    expect(awalanKode('DF', new Date('2026-10-31T18:00:00Z'))).toBe('DF-2611-');
    expect(awalanKode('DF', new Date('2026-11-18T05:00:00Z'))).toBe('DF-2611-');
  });

  it('nomor urut mulai 0001 dan naik satu', () => {
    expect(kodeBerikutnya('DF-2611-', null)).toBe('DF-2611-0001');
    expect(kodeBerikutnya('DF-2611-', 'DF-2611-0007')).toBe('DF-2611-0008');
  });
});

describe('daftarAnggota', () => {
  it('menyimpan Pengguna, Berkas KTP terenkripsi, dan Anggota berstatus menunggu', async () => {
    tx.anggota.findFirst.mockResolvedValue({ kode_pendaftaran: `${awalanKode('DF')}0006` });

    const hasil = await daftarAnggota(data, ktp);

    expect(hasil).toEqual({ kode: `${awalanKode('DF')}0007`, status: 'menunggu' });

    const pengguna = tx.pengguna.create.mock.calls[0][0].data;
    expect(pengguna.peran).toBe('anggota');
    expect(pengguna.password_hash).not.toBe(data.password);
    expect(await bcrypt.compare(data.password, pengguna.password_hash)).toBe(true);

    const berkas = tx.berkas.create.mock.calls[0][0].data;
    expect(berkas).toMatchObject({ entitas: 'ktp', mime: 'image/jpeg', ukuran: isiKtp.length });
    expect(berkas.isi.equals(isiKtp)).toBe(false); // tersimpan terenkripsi
    expect(decryptBuffer(berkas.isi).equals(isiKtp)).toBe(true);

    const anggota = tx.anggota.create.mock.calls[0][0].data;
    expect(anggota).toMatchObject({
      pengguna_id: 11,
      ktp_berkas_id: 21,
      status_akun: 'menunggu',
      nik_tersamar: '3201********0007',
      alamat: data.alamat,
      nomor_telepon: data.nomor_telepon,
    });
    expect(anggota.nik_hmac).toHaveLength(32); // VARBINARY(32), bukan NIK asli
    expect(JSON.stringify(anggota)).not.toContain(data.nik);
    // NIK lengkap hanya terenkripsi; PIN hanya bcrypt (Figma SA-03b/SA-61).
    expect(decryptBuffer(anggota.nik_terenkripsi).toString()).toBe(data.nik);
    expect(await bcrypt.compare(data.pin, anggota.pin_hash)).toBe(true);

    expect(tx.berkas.update).toHaveBeenCalledWith({ where: { id: 21 }, data: { entitas_id: 31 } });
  });

  it('menolak nama pengguna yang sudah dipakai (409)', async () => {
    tx.pengguna.findUnique.mockResolvedValue({ id: 1 });
    await expect(daftarAnggota(data, ktp)).rejects.toMatchObject({
      status: 409,
      code: 'KONFLIK',
    });
    expect(tx.pengguna.create).not.toHaveBeenCalled();
  });

  it('menolak NIK yang sudah terdaftar (409, kasus uji F baris 4)', async () => {
    tx.anggota.findUnique.mockResolvedValue({ id: 5, pengguna_id: 12, status_akun: 'aktif' });
    await expect(daftarAnggota(data, ktp)).rejects.toMatchObject({
      status: 409,
      message: 'NIK sudah terdaftar.',
    });
    expect(tx.pengguna.create).not.toHaveBeenCalled();
  });

  it('NIK berstatus menunggu juga ditolak (409)', async () => {
    tx.anggota.findUnique.mockResolvedValue({ id: 5, pengguna_id: 12, status_akun: 'menunggu' });
    await expect(daftarAnggota(data, ktp)).rejects.toMatchObject({ status: 409 });
  });

  it('NIK yang pernah ditolak boleh daftar ulang: baris lama diperbarui (BR-14)', async () => {
    tx.anggota.findUnique.mockResolvedValue({ id: 32, pengguna_id: 12, status_akun: 'ditolak' });
    tx.pengguna.findUnique.mockResolvedValue({ id: 12 }); // nama pengguna lamanya sendiri

    const hasil = await daftarAnggota(data, ktp);

    expect(hasil.status).toBe('menunggu');
    expect(tx.pengguna.create).not.toHaveBeenCalled();
    expect(tx.anggota.create).not.toHaveBeenCalled();
    expect(tx.pengguna.update.mock.calls[0][0].where).toEqual({ id: 12 });
    const ubah = tx.anggota.update.mock.calls[0][0];
    expect(ubah.where).toEqual({ id: 32 });
    expect(ubah.data).toMatchObject({
      status_akun: 'menunggu',
      kode_pendaftaran: hasil.kode,
      ktp_berkas_id: 21,
      alasan_tolak: null,
      diverifikasi_oleh: null,
      diverifikasi_pada: null,
    });
    expect(tx.berkas.update).toHaveBeenCalledWith({ where: { id: 21 }, data: { entitas_id: 32 } });
  });

  it('daftar ulang tetap menolak nama pengguna milik orang lain (409)', async () => {
    tx.anggota.findUnique.mockResolvedValue({ id: 32, pengguna_id: 12, status_akun: 'ditolak' });
    tx.pengguna.findUnique.mockResolvedValue({ id: 99 });
    await expect(daftarAnggota(data, ktp)).rejects.toMatchObject({ status: 409 });
    expect(tx.pengguna.update).not.toHaveBeenCalled();
  });

  it('mengubah pelanggaran UNIQUE dari basis data menjadi 409', async () => {
    tx.anggota.create.mockRejectedValue(Object.assign(new Error('unik'), { code: 'P2002' }));
    await expect(daftarAnggota(data, ktp)).rejects.toMatchObject({ status: 409 });
  });

  it('samarkanNik menyisakan 4 digit awal dan akhir', () => {
    expect(samarkanNik('3519123456780001')).toBe('3519********0001');
  });
});
