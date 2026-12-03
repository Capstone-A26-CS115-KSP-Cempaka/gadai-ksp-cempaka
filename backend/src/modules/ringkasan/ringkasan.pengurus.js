import { prisma } from '../../lib/prisma.js';
import { rentangBulanWib } from './ringkasan.service.js';

/**
 * Kartu bulan ini & Aktivitas Terbaru di beranda Pengurus (Figma "02 Beranda").
 * Modul: ringkasan · Penanggung jawab: Daniel (peringatan FR-20 milik Hafizh, dasbor FR-22 milik Atfal)
 * Tanpa NIK / foto KTP: anggota hanya kode & nama.
 */

const JUMLAH_AKTIVITAS = 5;
const ANGGOTA = { select: { kode_anggota: true, nama_sesuai_ktp: true } };
const keAnggota = (a) => ({ kode_anggota: a.kode_anggota, nama: a.nama_sesuai_ktp });

/** @param {Date} [sekarang] */
export async function ringkasanPengurus(sekarang = new Date()) {
  const { awal, akhir } = rentangBulanWib(sekarang);
  const [bunga, tebus, transaksi, pembayaran] = await Promise.all([
    prisma.pembayaranBunga.aggregate({
      where: { status: 'valid', tanggal_bayar: { gte: awal, lt: akhir } },
      _sum: { nominal: true },
      _count: { _all: true },
    }),
    prisma.transaksiGadai.aggregate({
      where: { status: 'ditebus', tanggal_tebus: { gte: awal, lt: akhir } },
      _sum: { pokok_tebus: true },
      _count: { _all: true },
    }),
    prisma.transaksiGadai.findMany({
      orderBy: [{ tanggal_gadai: 'desc' }, { id: 'desc' }],
      take: JUMLAH_AKTIVITAS,
      select: {
        kode: true,
        nama_barang_snap: true,
        pinjaman_disetujui: true,
        status: true,
        tanggal_gadai: true,
        anggota: ANGGOTA,
      },
    }),
    prisma.pembayaranBunga.findMany({
      orderBy: [{ tanggal_bayar: 'desc' }, { id: 'desc' }],
      take: JUMLAH_AKTIVITAS,
      select: {
        kode_kuitansi: true,
        nominal: true,
        metode: true,
        status: true,
        tanggal_bayar: true,
        transaksi: { select: { kode: true, nama_barang_snap: true, anggota: ANGGOTA } },
      },
    }),
  ]);

  return {
    bulan_ini: {
      bunga_diterima: Number(bunga._sum.nominal ?? 0n),
      jumlah_pembayaran: bunga._count._all,
      jumlah_penebusan: tebus._count._all,
      pokok_kembali: Number(tebus._sum.pokok_tebus ?? 0n),
    },
    transaksi_terakhir: transaksi.map((t) => ({
      kode: t.kode,
      anggota: keAnggota(t.anggota),
      nama_barang: t.nama_barang_snap,
      pinjaman: Number(t.pinjaman_disetujui),
      status: t.status,
      waktu: t.tanggal_gadai.toISOString(),
    })),
    pembayaran_terakhir: pembayaran.map((p) => ({
      kode_kuitansi: p.kode_kuitansi,
      kode: p.transaksi.kode,
      anggota: keAnggota(p.transaksi.anggota),
      nama_barang: p.transaksi.nama_barang_snap,
      nominal: Number(p.nominal),
      metode: p.metode,
      status: p.status,
      waktu: p.tanggal_bayar.toISOString(),
    })),
  };
}

export async function getRingkasanPengurus(_req, res, next) {
  try {
    res.json({ data: await ringkasanPengurus() });
  } catch (err) {
    next(err);
  }
}
