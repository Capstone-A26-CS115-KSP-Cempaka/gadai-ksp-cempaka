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

function rentangBulanWib(referensiTanggal, geserBulan = 0) {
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

  const [
    jumlahGadaiAktif,
    agregatPinjamanAktif,
    agregatBungaBulanIni,
    pemantauan,
    rekapBulanan,
  ] = await Promise.all([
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
} = {}) {
  const halaman = Math.max(1, Number(page) || 1);
  const batas = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (halaman - 1) * batas;

  if (status === 'menunggak') {
    const hasilPemantauan = await daftarPemantauan({ penanda: 'menunggak' });
    const semuaMenunggak = hasilPemantauan.data ?? [];
    const total = semuaMenunggak.length;
    const terpotong = semuaMenunggak.slice(skip, skip + batas);

    return {
      items: terpotong.map((item) => ({
        id: item.id,
        kode: item.kode,
        nama_barang_snap: item.nama_barang_snap,
        grade_kondisi: item.grade_kondisi ?? '-',
        lokasi_barang: item.lokasi_barang ?? '-',
        pinjaman_disetujui: Number(item.pinjaman_disetujui ?? 0),
        bunga_per_bulan: Number(item.bunga_per_bulan ?? 0),
        jatuh_tempo: item.jatuh_tempo,
        status: item.status,
        penanda_pemantauan: item.penanda ?? 'menunggak',
        anggota: item.anggota
          ? {
              kode_anggota: item.anggota.kode_anggota,
              nama_sesuai_ktp: item.anggota.nama_sesuai_ktp,
            }
          : null,
      })),
      meta: {
        page: halaman,
        limit: batas,
        total,
        total_halaman: Math.max(1, Math.ceil(total / batas)),
      },
    };
  }

  const where = status && status !== 'semua' ? { status } : {};

  const [total, daftar] = await Promise.all([
    prisma.transaksiGadai.count({ where }),
    prisma.transaksiGadai.findMany({
      where,
      orderBy: { tanggal_gadai: 'desc' },
      skip,
      take: batas,
      select: {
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
      },
    }),
  ]);

  return {
    items: daftar.map((item) => ({
      ...item,
      jumlah: Number(item.jumlah),
      pinjaman_disetujui: Number(item.pinjaman_disetujui),
      bunga_per_bulan: Number(item.bunga_per_bulan),
    })),
    meta: {
      page: halaman,
      limit: batas,
      total,
      total_halaman: Math.max(1, Math.ceil(total / batas)),
    },
  };
}