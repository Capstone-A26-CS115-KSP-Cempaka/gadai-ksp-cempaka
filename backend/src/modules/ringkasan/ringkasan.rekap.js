import Joi from 'joi';
import { prisma } from '../../lib/prisma.js';
import { rentangBulanWib } from './ringkasan.service.js';

/**
 * Rekap bulanan & ekspor CSV (FR-24) untuk pengurus dan pemilik.
 * Pendapatan bunga dihitung sama dengan dasbor FR-22 (pembayaran bunga berstatus valid);
 * bunga yang ikut dibayar saat tebus ditampilkan terpisah. Tanpa NIK/KTP.
 */

export const rekapQuery = Joi.object({
  bulan: Joi.string()
    .pattern(/^\d{4}-(0[1-9]|1[0-2])$/)
    .required()
    .messages({ '*': 'Pilih bulan dengan format YYYY-MM.' }),
});

/** "2026-11" → rentang WIB bulan itu. */
const rentang = (bulan) => {
  const [tahun, b] = bulan.split('-').map(Number);
  // Tanggal 15 tengah hari UTC selalu jatuh di bulan yang sama dalam WIB.
  return rentangBulanWib(new Date(Date.UTC(tahun, b - 1, 15, 12)), 0);
};

/**
 * @param {string} bulan 'YYYY-MM'
 * @returns {Promise<object>} angka rekap + daftar transaksi baru bulan itu
 */
export async function rekapBulanan(bulan) {
  const { awal, akhir, label } = rentang(bulan);
  const dalam = { gte: awal, lt: akhir };
  const [bunga, baru, tebus, lelang, beredar, transaksiBaru] = await Promise.all([
    prisma.pembayaranBunga.aggregate({
      where: { status: 'valid', tanggal_bayar: dalam },
      _sum: { nominal: true },
      _count: true,
    }),
    prisma.transaksiGadai.aggregate({
      where: { tanggal_gadai: dalam },
      _sum: { pinjaman_disetujui: true },
      _count: true,
    }),
    prisma.penebusan.aggregate({
      where: { status: 'valid', tanggal_tebus: dalam },
      _sum: { pokok: true, bunga: true },
      _count: true,
    }),
    prisma.transaksiGadai.aggregate({
      where: { status: 'dilelang', tanggal_lelang: dalam },
      _sum: { pinjaman_disetujui: true },
      _count: true,
    }),
    // Pokok beredar akhir bulan: sudah digadai sebelum akhir bulan, belum ditebus/dilelang saat itu.
    prisma.transaksiGadai.aggregate({
      where: {
        tanggal_gadai: { lt: akhir },
        AND: [
          { OR: [{ tanggal_tebus: null }, { tanggal_tebus: { gte: akhir } }] },
          { OR: [{ tanggal_lelang: null }, { tanggal_lelang: { gte: akhir } }] },
        ],
      },
      _sum: { pinjaman_disetujui: true },
      _count: true,
    }),
    prisma.transaksiGadai.findMany({
      where: { tanggal_gadai: dalam },
      orderBy: { tanggal_gadai: 'asc' },
      select: {
        kode: true,
        tanggal_gadai: true,
        nama_barang_snap: true,
        pinjaman_disetujui: true,
        status: true,
        anggota: { select: { kode_anggota: true } },
      },
    }),
  ]);
  const n = (v) => Number(v ?? 0n);
  return {
    bulan,
    label,
    pendapatan_bunga: n(bunga._sum.nominal),
    jumlah_pembayaran_bunga: bunga._count,
    bunga_saat_tebus: n(tebus._sum.bunga),
    pinjaman_baru: { jumlah: baru._count, nominal: n(baru._sum.pinjaman_disetujui) },
    penebusan: { jumlah: tebus._count, pokok: n(tebus._sum.pokok) },
    lelang: { jumlah: lelang._count, pokok: n(lelang._sum.pinjaman_disetujui) },
    pokok_beredar_akhir_bulan: {
      jumlah: beredar._count,
      nominal: n(beredar._sum.pinjaman_disetujui),
    },
    transaksi_baru: transaksiBaru.map((t) => ({
      kode: t.kode,
      tanggal_gadai: t.tanggal_gadai.toISOString().slice(0, 10),
      kode_anggota: t.anggota?.kode_anggota ?? '',
      nama_barang: t.nama_barang_snap,
      pinjaman: n(t.pinjaman_disetujui),
      status: t.status,
    })),
  };
}

/** Satu sel CSV: dikutip bila perlu; awalan =,+,-,@ dinetralkan agar tidak dijalankan Excel. */
export const selCsv = (v) => {
  let teks = String(v ?? '');
  if (/^[=+\-@]/.test(teks)) teks = `'${teks}`;
  return /[",\n\r]/.test(teks) ? `"${teks.replaceAll('"', '""')}"` : teks;
};

/** Rekap → teks CSV (UTF-8 dengan BOM supaya Excel membaca huruf dengan benar). */
export function rekapKeCsv(r) {
  const baris = [
    ['Rekap bulanan', r.label],
    [],
    ['Uraian', 'Jumlah', 'Nominal (Rp)'],
    ['Pendapatan bunga (pembayaran bunga)', r.jumlah_pembayaran_bunga, r.pendapatan_bunga],
    ['Bunga dibayar saat tebus', r.penebusan.jumlah, r.bunga_saat_tebus],
    ['Pinjaman baru', r.pinjaman_baru.jumlah, r.pinjaman_baru.nominal],
    ['Penebusan (pokok)', r.penebusan.jumlah, r.penebusan.pokok],
    ['Lelang (pokok)', r.lelang.jumlah, r.lelang.pokok],
    [
      'Pokok beredar akhir bulan',
      r.pokok_beredar_akhir_bulan.jumlah,
      r.pokok_beredar_akhir_bulan.nominal,
    ],
    [],
    ['Transaksi gadai baru'],
    ['Kode', 'Tanggal gadai', 'Kode anggota', 'Barang', 'Pinjaman (Rp)', 'Status'],
    ...r.transaksi_baru.map((t) => [
      t.kode,
      t.tanggal_gadai,
      t.kode_anggota,
      t.nama_barang,
      t.pinjaman,
      t.status,
    ]),
  ];
  return `\uFEFF${baris.map((b) => b.map(selCsv).join(',')).join('\r\n')}\r\n`;
}

/** GET /api/v1/ringkasan/rekap?bulan=YYYY-MM */
export async function getRekap(req, res, next) {
  try {
    res.json({ data: await rekapBulanan(req.validated.query.bulan) });
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/ringkasan/rekap/ekspor?bulan=YYYY-MM → unduhan CSV */
export async function getRekapEkspor(req, res, next) {
  try {
    const { bulan } = req.validated.query;
    const csv = rekapKeCsv(await rekapBulanan(bulan));
    res.set({
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="rekap-${bulan}.csv"`,
      'Cache-Control': 'no-store',
    });
    res.send(csv);
  } catch (err) {
    next(err);
  }
}
