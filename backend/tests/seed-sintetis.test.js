/**
 * Tes seeder data sintetis: simulasi pengisi kekosongan (tanpa basis data) dan pemeriksaannya.
 * Riwayat tiruan dibuat di sini; pemuatan ke basis data diuji manual (npm run db:seed:sintetis -- --uji).
 */
import { describe, it, expect } from 'vitest';
import { tambahBulan } from '../src/utils/hitung.js';
import {
  HARI,
  akhirHariWib,
  jt,
  padaJamWib,
  pembangkitAcak,
  polaHari,
  potret,
  simulasikan,
  tanggalWib,
} from '../prisma/sintetis/simulasi.js';
import {
  bacaPilihan,
  TANGGAL_ACUAN,
  benihTanggal,
  hariAcuan,
  periksaHasil,
  periksaKejadian,
} from '../prisma/seed-sintetis.js';

const PARAMETER = { bunga_persen: 2, ambang: 7, batasLelang: 4 };
const tgl = (s) => new Date(`${s}T00:00:00Z`);
const POTONG = akhirHariWib(tgl('2026-10-31'));
const HARI_INI = tgl('2026-12-11');

/** Riwayat tiruan: 40 anggota, gadai sejak 2024, bayar bulanan dengan keterlambatan acak. */
function riwayatTiruan() {
  const { acak, pilih } = pembangkitAcak(42);
  const transaksi = [];
  const pengajuan = [];
  let id = 1;
  for (let a = 1; a <= 40; a++) {
    for (let mulai = tgl('2024-01-02'); mulai < POTONG;) {
      let hari = tanggalWib(new Date(mulai.getTime() + Math.floor(acak() * 25) * HARI));
      if (hari.getUTCDay() === 0) hari = new Date(hari.getTime() + HARI);
      const tanggal_gadai = padaJamWib(hari, 9 + acak() * 5);
      if (tanggal_gadai > POTONG) break;
      const pinjaman = pilih([500_000, 1_000_000, 2_500_000, 4_000_000]);
      const t = {
        id,
        kode: `GD-${id}`,
        anggota_id: a,
        pengajuan_id: id,
        tanggal_gadai,
        pinjaman,
        bunga_persen: 2,
        tebus: null,
        lelang: null,
        metode_tebus: null,
        hasil_lelang: null,
        bayar: [],
      };
      const lama = 1 + Math.floor(acak() * 7);
      const dilelang = acak() < 0.05;
      const macet = dilelang ? Math.floor(acak() * 2) : lama;
      for (let n = 1; n <= macet; n++) {
        const w = padaJamWib(new Date(jt(t, n).getTime() + Math.floor(acak() * 12 - 6) * HARI), 10);
        if (w > POTONG) break;
        t.bayar.push({ tanggal_bayar: w, bulan_dari: n, bulan_sampai: n, metode: 'tunai' });
      }
      const selesai = dilelang
        ? padaJamWib(
            new Date(tambahBulan(tanggalWib(tanggal_gadai), macet + 4).getTime() + 5 * HARI),
            11,
          )
        : padaJamWib(new Date(jt(t, lama).getTime() - 2 * HARI), 11);
      if (selesai <= POTONG) {
        if (dilelang) {
          t.lelang = selesai;
          t.hasil_lelang = Math.round(pinjaman * 1.3);
        } else {
          t.tebus = selesai;
          t.metode_tebus = 'tunai';
        }
      }
      transaksi.push(t);
      const diajukan = new Date(tanggal_gadai.getTime() - 40 * 60_000);
      pengajuan.push({
        id,
        anggota_id: a,
        status: 'selesai',
        diajukan_pada: diajukan,
        ditinjau_pada: new Date(diajukan.getTime() + 25 * 60_000),
      });
      if (acak() < 0.1)
        pengajuan.push({
          id: 100_000 + id,
          anggota_id: a,
          status: acak() < 0.7 ? 'ditolak' : 'dibatalkan',
          diajukan_pada: diajukan,
          ditinjau_pada: new Date(diajukan.getTime() + 20 * 60_000),
        });
      id++;
      mulai = new Date((selesai < POTONG ? selesai : tanggal_gadai).getTime() + 5 * HARI);
    }
  }
  return { transaksi, pengajuan, anggotaAktif: new Set(transaksi.map((t) => t.anggota_id)) };
}

const DATA = riwayatTiruan();
const jalankan = (benih = 1, horizonHari = 14) =>
  simulasikan({
    ...DATA,
    potong: POTONG,
    hariIni: HARI_INI,
    horizonHari,
    benih,
    parameter: PARAMETER,
  });

describe('tanggal WIB', () => {
  it('tanggal, jam, dan akhir hari mengikuti WIB', () => {
    expect(tanggalWib(new Date('2026-10-31T18:00:00Z')).toISOString()).toBe(
      '2026-11-01T00:00:00.000Z',
    );
    expect(padaJamWib(tgl('2026-11-02'), 9.5).toISOString()).toBe('2026-11-02T02:30:00.000Z');
    expect(akhirHariWib(tgl('2026-10-31')).toISOString()).toBe('2026-10-31T16:59:59.999Z');
  });
});

describe('potret penanda', () => {
  const t = (bulan) => ({
    tanggal_gadai: padaJamWib(tgl('2026-06-10'), 10),
    pinjaman: 1_000_000,
    tebus: null,
    lelang: null,
    bayar: bulan
      ? [{ tanggal_bayar: padaJamWib(tgl('2026-06-20'), 10), bulan_dari: 1, bulan_sampai: bulan }]
      : [],
  });
  it('sama dengan aturan Pemantauan: lancar, jatuh tempo, menunggak, batas, siap lelang', () => {
    const D = akhirHariWib(tgl('2026-11-05'));
    // jatuh tempo bulan ke-1..6: 10 Jul, 10 Agu, 10 Sep, 10 Okt, 10 Nov, 10 Des
    expect(potret([t(4)], D).jatuh_tempo).toBe(1); // berikutnya 10 Nov, 5 hari lagi
    expect(potret([t(5)], D).lancar).toBe(1);
    expect(potret([t(3)], D).menunggak).toBe(1); // 10 Okt lewat
    expect(potret([t(1)], D).batas_lelang).toBe(1); // Agu, Sep, Okt lewat
    expect(potret([t(0)], D).siap_lelang).toBe(1);
  });
});

describe('simulasi pengisi kekosongan', () => {
  const hasil = jalankan();
  const G = hasil.G;

  it('tidak ada tanggal masa depan dan tidak ada kegiatan hari Minggu', () => {
    expect(G.toISOString()).toBe(akhirHariWib(tgl('2026-12-10')).toISOString());
    for (const e of hasil.kejadian) {
      expect(e.waktu > POTONG && e.waktu <= G).toBe(true);
      expect(tanggalWib(e.waktu).getUTCDay()).not.toBe(0);
    }
  });

  it('lolos pemeriksaan aturan basis data dan aplikasi', () => {
    expect(() =>
      periksaKejadian(hasil.kejadian, { potong: POTONG, G, batasLelang: 4 }),
    ).not.toThrow();
  });

  it('bayar di muka hanya untuk bulan yang belum jatuh tempo per hari ini', () => {
    const diMuka = hasil.kejadian.filter((e) => e.di_muka);
    expect(diMuka.length).toBeGreaterThan(0);
    for (const e of diMuka) {
      expect(jt(e.t, e.dari) >= HARI_INI).toBe(true);
      expect(e.waktu >= new Date(G.getTime() - 28 * HARI)).toBe(true);
    }
  });

  it('tanpa masa tahan tidak ada bayar di muka', () => {
    expect(jalankan(1, 0).kejadian.some((e) => e.di_muka)).toBe(false);
  });

  it('hasil sama untuk benih yang sama, berbeda untuk benih lain', () => {
    const ringkas = (h) => h.kejadian.map((e) => `${e.jenis}@${e.waktu.toISOString()}`).join('|');
    expect(ringkas(jalankan())).toBe(ringkas(hasil));
    expect(ringkas(jalankan(2))).not.toBe(ringkas(hasil));
  });

  it('data masukan tidak berubah', () => {
    const sebelum = DATA.transaksi.reduce((n, t) => n + t.bayar.length, 0);
    jalankan(3);
    expect(DATA.transaksi.reduce((n, t) => n + t.bayar.length, 0)).toBe(sebelum);
    expect(DATA.transaksi.every((t) => !t.tebus || t.tebus <= POTONG)).toBe(true);
  });

  it('ada gadai baru, pembayaran, dan tebus setelah data historis', () => {
    const jenis = new Set(hasil.kejadian.map((e) => e.jenis));
    for (const j of ['gadai', 'bayar', 'tebus']) expect(jenis.has(j)).toBe(true);
  });

  it('gagal bila tidak ada kekosongan', () => {
    expect(() =>
      simulasikan({
        ...DATA,
        potong: POTONG,
        hariIni: tgl('2026-11-01'),
        benih: 1,
        parameter: PARAMETER,
      }),
    ).toThrow(/Tidak ada kekosongan/);
  });
});

describe('pola hari', () => {
  it('rata-rata transaksi per hari buka menurut hari', () => {
    const w = (s) => padaJamWib(tgl(s), 10);
    const t = {
      tanggal_gadai: w('2026-11-02'), // Senin
      tebus: w('2026-11-09'), // Senin
      bayar: [{ tanggal_bayar: w('2026-11-02') }, { tanggal_bayar: w('2026-11-06') }], // Senin, Jumat
    };
    const hasil = polaHari([t], POTONG, akhirHariWib(tgl('2026-11-30')));
    expect(hasil[1]).toBe(1.5); // 3 transaksi dalam 2 hari Senin
    expect(hasil[5]).toBe(1);
    expect(hasil[0]).toBe(0);
  });
});

describe('pemeriksaan seeder', () => {
  it('menolak data yang melanggar aturan', () => {
    const t = {
      kode: 'GD-1',
      tanggal_gadai: padaJamWib(tgl('2026-10-01'), 9),
      pinjaman: 1_000_000,
      bayar: [],
    };
    const G = akhirHariWib(tgl('2026-12-10'));
    const bayar = (dari, w) => ({
      jenis: 'bayar',
      t,
      dari,
      sampai: dari,
      waktu: padaJamWib(tgl(w), 10),
    });
    expect(() =>
      periksaKejadian([bayar(2, '2026-11-02')], { potong: POTONG, G, batasLelang: 4 }),
    ).toThrow(/berurutan/);
    expect(() =>
      periksaKejadian([bayar(1, '2026-11-01')], { potong: POTONG, G, batasLelang: 4 }),
    ).toThrow(/Minggu/);
    expect(() =>
      periksaKejadian([bayar(1, '2026-12-12')], { potong: POTONG, G, batasLelang: 4 }),
    ).toThrow(/rentang/);
    const lelang = {
      jenis: 'lelang',
      t,
      waktu: padaJamWib(tgl('2026-11-20'), 10),
      hasil: 1,
      bulan_tertunggak: 1,
    };
    expect(() => periksaKejadian([lelang], { potong: POTONG, G, batasLelang: 4 })).toThrow(
      /lelang/,
    );
  });

  it('batas wajar gadai bermasalah dan jumlah aktif', () => {
    const normal = { aktif: [600, 650] };
    const titik = (awal, akhir, aktif = 600) => [
      { hari: 0, hasil: { persen_bermasalah: awal, aktif } },
      { hari: 14, hasil: { persen_bermasalah: akhir, aktif } },
    ];
    expect(periksaHasil(titik(12, 16), normal)).toEqual([]);
    expect(periksaHasil(titik(5, 16), normal)).toHaveLength(1);
    expect(periksaHasil(titik(12, 30), normal)).toHaveLength(1);
    expect(periksaHasil(titik(12, 16, 400), normal)).toHaveLength(1);
  });

  it('pilihan baris perintah dan benih tanggal', () => {
    expect(bacaPilihan(['--uji', '--hari=7', '--benih=5'])).toMatchObject({
      uji: true,
      hari: 7,
      benih: 5,
    });
    expect(bacaPilihan([])).toMatchObject({ uji: false, ulang: false, hari: 14, benih: null });
    expect(() => bacaPilihan(['--hari=40'])).toThrow();
    expect(() => bacaPilihan(['--apa'])).toThrow(/tidak dikenal/);
    expect(benihTanggal(tgl('2026-12-11'))).toBe(20261211);
  });

  it('tanggal acuan tetap: hasil sama kapan pun dijalankan, tanpa tanggal masa depan', () => {
    expect(TANGGAL_ACUAN).toBe('2026-12-11');
    const acuan = hariAcuan(new Date('2026-12-11T01:00:00Z'));
    expect(hariAcuan(new Date('2027-03-05T10:00:00Z')).getTime()).toBe(acuan.getTime());
    expect(benihTanggal(acuan)).toBe(20261211);
    // 10 Des 2026 pukul 23.30 WIB: acuan belum tiba
    expect(() => hariAcuan(new Date('2026-12-10T16:30:00Z'))).toThrow(/belum tiba/);
  });
});
