import { prisma } from '../../lib/prisma.js';
import { daftarPemantauan } from '../pemantauan/pemantauan.service.js';

const OFFSET_WIB_MS = 7 * 60 * 60 * 1000;
const NAMA_BULAN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const SELECT_TRANSAKSI_PEMANTAUAN = {
  id: true,
  kode: true,
  nama_barang_snap: true,
  jumlah: true,
  grade_kondisi: true,
  pinjaman_disetujui: true,
  bunga_per_bulan: true,
  tanggal_gadai: true,
  jatuh_tempo: true,
  lokasi_barang: true,
  status: true,
  anggota: {
    select: {
      kode_anggota: true,
      nama_sesuai_ktp: true,
    },
  },
};

export function rentangBulanWib(referensiTanggal, geserBulan = 0) {
  const waktuWib = new Date(referensiTanggal.getTime() + OFFSET_WIB_MS);
  const tahun = waktuWib.getUTCFullYear();
  const bulan = waktuWib.getUTCMonth() + geserBulan;

  const awalUtc = Date.UTC(tahun, bulan, 1, 0, 0, 0, 0) - OFFSET_WIB_MS;
  const akhirUtc = Date.UTC(tahun, bulan + 1, 1, 0, 0, 0, 0) - OFFSET_WIB_MS;
  const tanggalLabel = new Date(Date.UTC(tahun, bulan, 1));

  return {
    awal: new Date(awalUtc),
    akhir: new Date(akhirUtc),
    label: `${NAMA_BULAN[tanggalLabel.getUTCMonth()]} ${tanggalLabel.getUTCFullYear()}`,
  };
}

/**
 * Menghitung ringkasan metrik koperasi untuk Dasbor Pemilik (FR-22).
 * Menggunakan status DB (`gadai_aktif`, `valid`) dan hitungan `menunggak` dari modul pemantauan.
 * Tidak menyentuh data sensitif anggota (NIK / foto KTP).
 */
export async function getRingkasanDasbor(referensiTanggal = new Date()) {
  const bulanIni = rentangBulanWib(referensiTanggal, 0);

  const [jumlahGadaiAktif, agregatPinjamanAktif, agregatBungaBulanIni, pemantauan, rekapBulanan] =
    await Promise.all([
      prisma.transaksiGadai.count({
        where: { status: 'gadai_aktif' },
      }),
      prisma.transaksiGadai.aggregate({
        where: { status: 'gadai_aktif' },
        _sum: { pinjaman_disetujui: true },
      }),
      prisma.pembayaranBunga.aggregate({
        where: {
          status: 'valid',
          tanggal_bayar: {
            gte: bulanIni.awal,
            lt: bulanIni.akhir,
          },
        },
        _sum: { nominal: true },
      }),
      daftarPemantauan({}),
      hitungGrafikBulanan(referensiTanggal),
    ]);

  return {
    jumlah_gadai_aktif: jumlahGadaiAktif,
    total_pinjaman_beredar: Number(agregatPinjamanAktif._sum.pinjaman_disetujui ?? 0n),
    bunga_diterima_bulan_ini: Number(agregatBungaBulanIni._sum.nominal ?? 0n),
    jumlah_menunggak: pemantauan?.ringkasan?.menunggak ?? 0,
    grafik_bulanan: rekapBulanan,
  };
}

/**
 * Rekap pinjaman cair & bunga diterima selama 6 bulan terakhir (berbasis WIB).
 */
async function hitungGrafikBulanan(referensiTanggal) {
  const rentangDaftar = [];
  for (let i = 5; i >= 0; i -= 1) {
    rentangDaftar.push(rentangBulanWib(referensiTanggal, -i));
  }

  return Promise.all(
    rentangDaftar.map(async ({ awal, akhir, label }) => {
      const [pinjaman, bunga] = await Promise.all([
        prisma.transaksiGadai.aggregate({
          where: { tanggal_gadai: { gte: awal, lt: akhir } },
          _sum: { pinjaman_disetujui: true },
        }),
        prisma.pembayaranBunga.aggregate({
          where: { status: 'valid', tanggal_bayar: { gte: awal, lt: akhir } },
          _sum: { nominal: true },
        }),
      ]);

      return {
        periode: label,
        pinjaman_cair: Number(pinjaman._sum.pinjaman_disetujui ?? 0n),
        bunga_diterima: Number(bunga._sum.nominal ?? 0n),
      };
    }),
  );
}

/**
 * Daftar transaksi gadai & pemantauan terpaginasi untuk portal Pemilik (mode baca saja).
 * Privasi terjaga: tidak menyertakan nik_hmac, nik_tersamar, maupun ktp_berkas_id.
 */
export async function getDaftarTransaksiPemantauan({
  status = 'semua',
  page = 1,
  limit = 20,
  cari,
  jenis_barang_id,
  jatuh_tempo_dari,
  jatuh_tempo_sampai,
} = {}) {
  const halaman = Math.max(1, Number(page) || 1);
  const batas = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (halaman - 1) * batas;

  let where = {};
  let setKodeMenunggak = new Set();

  if (status === 'menunggak') {
    const hasilPemantauan = await daftarPemantauan({ penanda: 'menunggak' });
    const kodeMenunggak = (hasilPemantauan.data ?? []).map((item) => item.kode);
    setKodeMenunggak = new Set(kodeMenunggak);

    if (kodeMenunggak.length === 0) {
      return {
        items: [],
        meta: {
          page: halaman,
          limit: batas,
          total: 0,
          total_halaman: 1,
        },
      };
    }

    where = { kode: { in: kodeMenunggak } };
  } else {
    if (status && status !== 'semua') {
      where = { status };
    }
    if (status === 'semua' || status === 'gadai_aktif') {
      const hasilPemantauan = await daftarPemantauan({ penanda: 'menunggak' });
      setKodeMenunggak = new Set((hasilPemantauan.data ?? []).map((item) => item.kode));
    }
  }

  const kata = cari?.trim().replace(/[%_[]/g, '[$&]');
  const saringan = [
    kata && {
      OR: [
        { kode: { contains: kata } },
        { nama_barang_snap: { contains: kata } },
        { anggota: { nama_sesuai_ktp: { contains: kata } } },
        { anggota: { kode_anggota: { contains: kata } } },
      ],
    },
    jenis_barang_id && { jenis_barang_id },
    (jatuh_tempo_dari || jatuh_tempo_sampai) && {
      jatuh_tempo: {
        ...(jatuh_tempo_dari && { gte: new Date(`${jatuh_tempo_dari}T00:00:00Z`) }),
        ...(jatuh_tempo_sampai && { lte: new Date(`${jatuh_tempo_sampai}T00:00:00Z`) }),
      },
    },
  ].filter(Boolean);
  if (saringan.length) where = { AND: [where, ...saringan] };

  const [total, daftar] = await Promise.all([
    prisma.transaksiGadai.count({ where }),
    prisma.transaksiGadai.findMany({
      where,
      orderBy: { tanggal_gadai: 'desc' },
      skip,
      take: batas,
      select: SELECT_TRANSAKSI_PEMANTAUAN,
    }),
  ]);

  return {
    items: daftar.map((item) => ({
      ...item,
      jumlah: Number(item.jumlah),
      pinjaman_disetujui: Number(item.pinjaman_disetujui),
      bunga_per_bulan: Number(item.bunga_per_bulan),
      penanda_pemantauan: setKodeMenunggak.has(item.kode) ? 'menunggak' : null,
    })),
    meta: {
      page: halaman,
      limit: batas,
      total,
      total_halaman: Math.max(1, Math.ceil(total / batas)),
    },
  };
}
