import { prisma } from '../../lib/prisma.js';

/**
 * Menghitung ringkasan metrik koperasi untuk Dasbor Pemilik & Pengurus.
 * Tidak menyentuh data sensitif anggota (NIK / foto KTP).
 */
export async function getRingkasanDasbor() {
  const sekarang = new Date();
  const awalBulanIni = new Date(sekarang.getFullYear(), sekarang.getMonth(), 1);
  const awalBulanDepan = new Date(sekarang.getFullYear(), sekarang.getMonth() + 1, 1);

  const [
    jumlahGadaiAktif,
    agregatPinjamanAktif,
    agregatBungaBulanIni,
    jumlahMenunggak,
    rekapBulanan,
  ] = await Promise.all([
    prisma.transaksiGadai.count({
      where: { status: { in: ['aktif', 'menunggak'] } },
    }),
    prisma.transaksiGadai.aggregate({
      where: { status: { in: ['aktif', 'menunggak'] } },
      _sum: { pinjaman_disetujui: true },
    }),
    prisma.pembayaranBunga.aggregate({
      where: {
        status: 'sah',
        tanggal_bayar: {
          gte: awalBulanIni,
          lt: awalBulanDepan,
        },
      },
      _sum: { nominal: true },
    }),
    prisma.transaksiGadai.count({
      where: { status: 'menunggak' },
    }),
    hitungGrafikBulanan(sekarang),
  ]);

  return {
    jumlah_gadai_aktif: jumlahGadaiAktif,
    total_pinjaman_beredar: Number(agregatPinjamanAktif._sum.pinjaman_disetujui ?? 0n),
    bunga_diterima_bulan_ini: Number(agregatBungaBulanIni._sum.nominal ?? 0n),
    jumlah_menunggak: jumlahMenunggak,
    grafik_bulanan: rekapBulanan,
  };
}

/**
 * Rekap pinjaman cair & bunga diterima selama 6 bulan terakhir.
 */
async function hitungGrafikBulanan(referensiTanggal) {
  const hasil = [];
  const namaBulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

  for (let i = 5; i >= 0; i -= 1) {
    const awal = new Date(referensiTanggal.getFullYear(), referensiTanggal.getMonth() - i, 1);
    const akhir = new Date(referensiTanggal.getFullYear(), referensiTanggal.getMonth() - i + 1, 1);

    const [pinjaman, bunga] = await Promise.all([
      prisma.transaksiGadai.aggregate({
        where: { tanggal_gadai: { gte: awal, lt: akhir } },
        _sum: { pinjaman_disetujui: true },
      }),
      prisma.pembayaranBunga.aggregate({
        where: { status: 'sah', tanggal_bayar: { gte: awal, lt: akhir } },
        _sum: { nominal: true },
      }),
    ]);

    hasil.push({
      periode: `${namaBulan[awal.getMonth()]} ${awal.getFullYear()}`,
      pinjaman_cair: Number(pinjaman._sum.pinjaman_disetujui ?? 0n),
      bunga_diterima: Number(bunga._sum.nominal ?? 0n),
    });
  }

  return hasil;
}

/**
 * Daftar transaksi gadai & status pemantauan untuk mode baca saja (Pemilik).
 * Privasi terjaga: tidak menyertakan nik_hmac, nik_tersamar, maupun ktp_berkas_id.
 */
export async function getDaftarTransaksiPemantauan({ status } = {}) {
  const where = status && status !== 'semua' ? { status } : {};

  const daftar = await prisma.transaksiGadai.findMany({
    where,
    orderBy: { tanggal_gadai: 'desc' },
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
  });

  return daftar.map((item) => ({
    ...item,
    jumlah: Number(item.jumlah),
    pinjaman_disetujui: Number(item.pinjaman_disetujui),
    bunga_per_bulan: Number(item.bunga_per_bulan),
  }));
}