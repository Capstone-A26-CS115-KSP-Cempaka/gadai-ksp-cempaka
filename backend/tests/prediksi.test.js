/** Tes prediksi risiko tunggakan (FR-19): data ke ai-service, simpan, hasil_aktual, jadwal. Prisma tiruan. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const db = vi.hoisted(() => ({
  anggota: { findUnique: vi.fn() },
  transaksiGadai: { findUnique: vi.fn(), findMany: vi.fn() },
  prediksiTunggakan: {
    upsert: vi.fn((arg) => ({ upsert: arg })),
    deleteMany: vi.fn(),
    findMany: vi.fn(),
    findFirst: vi.fn(),
    updateMany: vi.fn(),
  },
  $transaction: vi.fn(async (ops) => ops),
}));
const ai = vi.hoisted(() => ({ callAiService: vi.fn() }));
vi.mock('../src/lib/prisma.js', () => ({ prisma: db }));
vi.mock('../src/lib/aiClient.js', () => ai);

const { env } = await import('../src/config/env.js');
const svc = await import('../src/modules/prediksi/prediksi.service.js');
const { msSampaiJadwal, jalankanSekali } =
  await import('../src/modules/prediksi/prediksi.jadwal.js');

const SEKARANG = new Date('2026-11-29T03:15:00Z'); // 29 Nov 2026 10.15 WIB
const tgl = (s) => new Date(`${s}T00:00:00Z`);

// Anggota dengan 1 gadai aktif (sudah bayar 1 bulan, 1 pembayaran batal tidak ikut) + 1 gadai ditebus.
const ANGGOTA = {
  id: 12,
  kode_anggota: 'AG-0012',
  alamat: 'RT 02 RW 03, Desa Morang, Kec. Kare, Kab. Madiun',
  dibuat_pada: new Date('2023-02-01T02:00:00Z'),
  transaksi: [
    {
      id: 101,
      kode: 'GD-2609-0456',
      status: 'gadai_aktif',
      tanggal_gadai: new Date('2026-09-15T02:00:00Z'),
      tanggal_tebus: null,
      tanggal_lelang: null,
      pinjaman_diminta: 5_000_000n,
      pinjaman_disetujui: 4_500_000n,
      pinjaman_maks_acuan: 5_200_000n,
      jenis_barang: { nama: 'Motor' },
      pembayaran_bunga: [{ tanggal_bayar: new Date('2026-10-14T04:00:00Z'), bulan_sampai: 1 }],
    },
    {
      id: 90,
      kode: 'GD-2601-0007',
      status: 'ditebus',
      tanggal_gadai: new Date('2026-01-05T02:00:00Z'),
      tanggal_tebus: new Date('2026-03-01T03:00:00Z'),
      tanggal_lelang: null,
      pinjaman_diminta: 1_000_000n,
      pinjaman_disetujui: 1_000_000n,
      pinjaman_maks_acuan: 1_200_000n,
      jenis_barang: { nama: 'Smartphone' },
      pembayaran_bunga: [],
    },
  ],
};

const HASIL = {
  kode: 'GD-2609-0456',
  bulan_ke: 3,
  periode: '2026-11-16',
  jatuh_tempo_target: '2026-12-15',
  probabilitas_menunggak: 0.734,
  label_risiko: 'tinggi',
  alasan: '1 bulan bunga belum dibayar · telat 42% dari jatuh tempo sebelumnya',
};
const JAWAB = {
  versi_model: 'lgbm-1.0',
  waktu_prediksi: '2026-11-29T10:15:00+07:00',
  prediksi: [HASIL],
};

let urlAsli;
beforeEach(() => {
  vi.clearAllMocks();
  urlAsli = env.aiService.url;
  env.aiService.url = 'http://ai.test';
  db.anggota.findUnique.mockResolvedValue(ANGGOTA);
  ai.callAiService.mockResolvedValue(JAWAB);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
  env.aiService.url = urlAsli;
  vi.restoreAllMocks();
});

describe('dataAnggota: isi permintaan ke ai-service', () => {
  it('semua gadai, pembayaran valid, kecamatan; target hanya Gadai Aktif; tanpa data pribadi', async () => {
    const d = await svc.dataAnggota(12, SEKARANG);
    expect(d.permintaan).toEqual({
      waktu_prediksi: '2026-11-29T03:15:00.000Z',
      anggota: { kode: 'AG-0012', tanggal_daftar: '2023-02-01T02:00:00.000Z', kecamatan: 'Kare' },
      gadai: [
        {
          kode: 'GD-2609-0456',
          tanggal_gadai: '2026-09-15T02:00:00.000Z',
          tanggal_tebus: null,
          tanggal_lelang: null,
          jenis_barang: 'Motor',
          pinjaman_diminta: 5_000_000,
          pinjaman_disetujui: 4_500_000,
          pinjaman_maks_acuan: 5_200_000,
        },
        {
          kode: 'GD-2601-0007',
          tanggal_gadai: '2026-01-05T02:00:00.000Z',
          tanggal_tebus: '2026-03-01T03:00:00.000Z',
          tanggal_lelang: null,
          jenis_barang: 'Smartphone',
          pinjaman_diminta: 1_000_000,
          pinjaman_disetujui: 1_000_000,
          pinjaman_maks_acuan: 1_200_000,
        },
      ],
      pembayaran: [
        { kode_gadai: 'GD-2609-0456', tanggal_bayar: '2026-10-14T04:00:00.000Z', bulan_sampai: 1 },
      ],
      target: ['GD-2609-0456'],
    });
    const pilih = db.anggota.findUnique.mock.calls[0][0].select;
    expect(pilih.transaksi.select.pembayaran_bunga.where).toEqual({ status: 'valid' });
    expect(pilih).not.toHaveProperty('nama_sesuai_ktp');
    expect(JSON.stringify(d.permintaan)).not.toMatch(/Morang|RT 02/);
  });

  it('kecamatan dari alamat, pola sama dengan data latih', () => {
    expect(svc.kecamatanDari('Desa X, Kec. Pilang Kenceng, Kab. Madiun')).toBe('Pilang Kenceng');
    expect(svc.kecamatanDari('Jl. Mawar 3, Madiun')).toBeNull();
    expect(svc.kecamatanDari(null)).toBeNull();
  });
});

describe('prediksiAnggota: simpan hasil', () => {
  it('upsert per transaksi + periode, tanggal sebagai @db.Date', async () => {
    expect(await svc.prediksiAnggota(12, SEKARANG)).toBe(1);
    expect(ai.callAiService).toHaveBeenCalledWith(
      '/api/v1/prediction/next-action',
      expect.objectContaining({ target: ['GD-2609-0456'] }),
    );
    const isi = {
      jatuh_tempo_target: tgl('2026-12-15'),
      probabilitas_menunggak: 0.734,
      label_risiko: 'tinggi',
      alasan: HASIL.alasan,
      versi_model: 'lgbm-1.0',
    };
    const kunci = { transaksi_id: 101, periode: tgl('2026-11-16') };
    expect(db.prediksiTunggakan.upsert).toHaveBeenCalledWith({
      where: { transaksi_id_periode: kunci },
      create: { ...kunci, ...isi, dibuat_pada: SEKARANG },
      update: { ...isi, dibuat_pada: SEKARANG },
    });
    expect(db.$transaction).toHaveBeenCalledTimes(1);
  });

  it('ai-service mati / jawaban rusak → null, tidak ada yang disimpan', async () => {
    for (const jawab of [null, {}, { prediksi: 'x', versi_model: 'v' }, { prediksi: [] }]) {
      ai.callAiService.mockResolvedValueOnce(jawab);
      expect(await svc.prediksiAnggota(12, SEKARANG)).toBeNull();
    }
    expect(db.prediksiTunggakan.upsert).not.toHaveBeenCalled();
  });

  it('hasil yang tidak sah atau bukan gadai aktif anggota ini diabaikan', async () => {
    ai.callAiService.mockResolvedValue({
      ...JAWAB,
      prediksi: [
        HASIL,
        { ...HASIL, label_risiko: 'parah' },
        { ...HASIL, probabilitas_menunggak: 1.2 },
        { ...HASIL, alasan: 'x'.repeat(201) },
        { ...HASIL, periode: '16-11-2026' },
        { ...HASIL, kode: 'GD-2601-0007' }, // sudah ditebus
      ],
    });
    expect(await svc.prediksiAnggota(12, SEKARANG)).toBe(1);
    expect(db.prediksiTunggakan.upsert).toHaveBeenCalledTimes(1);
  });

  it('anggota tanpa gadai aktif → 0 tanpa memanggil ai-service', async () => {
    db.anggota.findUnique.mockResolvedValue({ ...ANGGOTA, transaksi: [ANGGOTA.transaksi[1]] });
    expect(await svc.prediksiAnggota(12, SEKARANG)).toBe(0);
    expect(ai.callAiService).not.toHaveBeenCalled();
  });
});

describe('perbaruiPrediksi: pemicu setelah kejadian', () => {
  it('memprediksi seluruh gadai aktif anggota pemilik transaksi', async () => {
    db.transaksiGadai.findUnique.mockResolvedValue({ anggota_id: 12 });
    expect(await svc.perbaruiPrediksi(101)).toBe(1);
    expect(db.anggota.findUnique.mock.calls[0][0].where).toEqual({ id: 12 });
    expect(db.prediksiTunggakan.deleteMany).not.toHaveBeenCalled();
  });

  it('setelah koreksi: prediksi yang belum dinilai dihapus dulu', async () => {
    db.transaksiGadai.findUnique.mockResolvedValue({ anggota_id: 12 });
    await svc.perbaruiPrediksi(101, { hapusBelumDinilai: true });
    expect(db.prediksiTunggakan.deleteMany).toHaveBeenCalledWith({
      where: { transaksi_id: 101, hasil_aktual: null },
    });
  });

  it('galat apa pun tidak dilempar (aksi pengurus tetap sukses)', async () => {
    db.transaksiGadai.findUnique.mockRejectedValue(new Error('DB putus'));
    await expect(svc.perbaruiPrediksi(101)).resolves.toBeNull();
    db.transaksiGadai.findUnique.mockResolvedValue({ anggota_id: 12 });
    ai.callAiService.mockResolvedValue(null);
    await expect(svc.perbaruiPrediksi(101)).resolves.toBeNull();
  });

  it('tanpa AI_SERVICE_URL tidak menyentuh basis data', async () => {
    env.aiService.url = '';
    expect(await svc.perbaruiPrediksi(101)).toBeNull();
    expect(db.transaksiGadai.findUnique).not.toHaveBeenCalled();
  });
});

describe('nilaiHasilAktual: aturan sama dengan label latih', () => {
  // Gadai 15 Sep 2026 09.00 WIB; jatuh tempo ke-3 = 15 Des 2026 (batas bayar 15 Des 23.59 WIB).
  const t = (ubah = {}) => ({
    tanggal_gadai: new Date('2026-09-15T02:00:00Z'),
    tanggal_tebus: null,
    tanggal_lelang: null,
    pembayaran: [{ tanggal_bayar: new Date('2026-10-14T04:00:00Z'), bulan_sampai: 1 }],
    ...ubah,
  });
  const bayar = (iso, sampai) => ({ tanggal_bayar: new Date(iso), bulan_sampai: sampai });
  const JT3 = tgl('2026-12-15');

  it.each([
    ['belum bayar bulan 2–3 → menunggak', [], true],
    ['lunas s.d. bulan 3 sebelum jatuh tempo → lancar', [bayar('2026-12-10T03:00:00Z', 3)], false],
    ['dibayar 15 Des 23.30 WIB → masih tepat waktu', [bayar('2026-12-15T16:30:00Z', 3)], false],
    [
      'dibayar 16 Des 00.05 WIB → telat sehari = menunggak',
      [bayar('2026-12-15T17:05:00Z', 3)],
      true,
    ],
    ['baru lunas s.d. bulan 2 → menunggak', [bayar('2026-12-01T03:00:00Z', 2)], true],
  ])('%s', (_, tambahan, harap) => {
    const x = t();
    x.pembayaran = [...x.pembayaran, ...tambahan];
    expect(svc.nilaiHasilAktual(x, JT3)).toBe(harap);
  });

  it('ditebus pada hari jatuh tempo → lancar; ditebus sebelumnya → tidak dinilai', () => {
    expect(svc.nilaiHasilAktual(t({ tanggal_tebus: new Date('2026-12-15T09:00:00Z') }), JT3)).toBe(
      false,
    );
    expect(
      svc.nilaiHasilAktual(t({ tanggal_tebus: new Date('2026-12-14T09:00:00Z') }), JT3),
    ).toBeNull();
    expect(
      svc.nilaiHasilAktual(t({ tanggal_lelang: new Date('2026-12-01T09:00:00Z') }), JT3),
    ).toBeNull();
  });

  it('dilelang pada hari jatuh tempo tanpa bayar → menunggak', () => {
    expect(svc.nilaiHasilAktual(t({ tanggal_lelang: new Date('2026-12-15T05:00:00Z') }), JT3)).toBe(
      true,
    );
  });

  it('akhir bulan (BR-03) dan tanggal yang tidak cocok (gadai dikoreksi) → tidak dinilai', () => {
    const akhir = t({ tanggal_gadai: new Date('2026-01-31T02:00:00Z'), pembayaran: [] });
    expect(svc.nilaiHasilAktual(akhir, tgl('2026-02-28'))).toBe(true);
    expect(svc.nilaiHasilAktual(t(), tgl('2026-12-14'))).toBeNull();
  });
});

describe('isiHasilAktual dan prediksiHarian', () => {
  const baris = (id, jt, transaksi) => ({ id, jatuh_tempo_target: tgl(jt), transaksi });
  const gadai = (bayar) => ({
    tanggal_gadai: new Date('2026-09-15T02:00:00Z'),
    tanggal_tebus: null,
    tanggal_lelang: null,
    pembayaran_bunga: bayar,
  });

  it('mengelompokkan menunggak/lancar; yang tidak dinilai tetap kosong', async () => {
    db.prediksiTunggakan.findMany.mockResolvedValue([
      baris(
        1,
        '2026-10-15',
        gadai([{ tanggal_bayar: new Date('2026-10-14T04:00:00Z'), bulan_sampai: 1 }]),
      ),
      baris(
        2,
        '2026-11-15',
        gadai([{ tanggal_bayar: new Date('2026-10-14T04:00:00Z'), bulan_sampai: 1 }]),
      ),
      baris(3, '2026-11-14', gadai([])), // tanggal tidak cocok
    ]);
    expect(await svc.isiHasilAktual(SEKARANG)).toEqual({ menunggak: 1, lancar: 1 });
    expect(db.prediksiTunggakan.findMany.mock.calls[0][0].where).toEqual({
      hasil_aktual: null,
      jatuh_tempo_target: { lt: tgl('2026-11-29'), gte: tgl('2026-08-31') },
    });
    expect(db.prediksiTunggakan.updateMany).toHaveBeenCalledWith({
      where: { id: { in: [2] }, hasil_aktual: null },
      data: { hasil_aktual: true },
    });
    expect(db.prediksiTunggakan.updateMany).toHaveBeenCalledWith({
      where: { id: { in: [1] }, hasil_aktual: null },
      data: { hasil_aktual: false },
    });
  });

  it('prediksi ulang semua anggota bergadai aktif; satu gagal tidak menghentikan yang lain', async () => {
    db.prediksiTunggakan.findMany.mockResolvedValue([]);
    db.transaksiGadai.findMany.mockResolvedValue([
      { anggota_id: 12 },
      { anggota_id: 13 },
      { anggota_id: 14 },
    ]);
    ai.callAiService
      .mockResolvedValueOnce(JAWAB)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(JAWAB);
    db.anggota.findUnique
      .mockResolvedValueOnce(ANGGOTA)
      .mockResolvedValueOnce(ANGGOTA)
      .mockRejectedValueOnce(new Error('DB putus'));
    expect(await svc.prediksiHarian(SEKARANG)).toEqual({
      hasil_aktual: { menunggak: 0, lancar: 0 },
      anggota: 3,
      tersimpan: 1,
      gagal: 2,
    });
    expect(db.transaksiGadai.findMany.mock.calls[0][0]).toMatchObject({
      where: { status: 'gadai_aktif' },
      distinct: ['anggota_id'],
    });
  });

  it('tanpa AI_SERVICE_URL hanya mengisi hasil_aktual', async () => {
    env.aiService.url = '';
    db.prediksiTunggakan.findMany.mockResolvedValue([]);
    const r = await jalankanSekali(SEKARANG);
    expect(r.anggota).toBe(0);
    expect(db.transaksiGadai.findMany).not.toHaveBeenCalled();
  });
});

describe('msSampaiJadwal: 00.30 WIB berikutnya', () => {
  it.each([
    ['2026-11-29T03:15:00Z', '2026-11-29T17:30:00Z'], // 10.15 WIB → nanti malam
    ['2026-11-29T17:30:00Z', '2026-11-30T17:30:00Z'], // tepat 00.30 → besok
    ['2026-11-29T18:00:00Z', '2026-11-30T17:30:00Z'], // 01.00 WIB → malam berikutnya
    ['2026-12-31T17:00:00Z', '2026-12-31T17:30:00Z'], // pergantian tahun
  ])('%s → %s', (dari, ke) => {
    expect(msSampaiJadwal(new Date(dari))).toBe(new Date(ke) - new Date(dari));
  });
});
