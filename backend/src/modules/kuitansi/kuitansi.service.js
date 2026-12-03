import Joi from 'joi';
import { prisma } from '../../lib/prisma.js';
import { tanggalWib } from '../pengajuan/pengajuan.peninjauan.js';

/**
 * Riwayat & kuitansi lintas transaksi (tab Riwayat & kuitansi, Pembayaran & Tebus).
 * Surat gadai (GD-…), kuitansi bayar bunga dan penebusan (KW-…), termasuk yang Batal.
 * Pembatalan hanya di hari pencatatan (WIB); `bisa_batal` menandainya untuk tombol Batalkan.
 * Penanggung jawab: Daniel.
 */

export const JENIS = ['semua', 'surat', 'bayar', 'tebus'];
const MAKS = 100;

export const daftarQuery = Joi.object({
  jenis: Joi.string()
    .valid(...JENIS)
    .default('semua'),
  cari: Joi.string().trim().max(50).allow(''),
});

const JAM_WIB = 7 * 3600_000;
const isoWib = (w) => `${new Date(w.getTime() + JAM_WIB).toISOString().slice(0, 19)}+07:00`;
const hari = (w) => tanggalWib(w).toISOString().slice(0, 10);
const anggotaDari = (t) => ({ nama: t.anggota.nama_sesuai_ktp, kode: t.anggota.kode_anggota });
const PILIH_T = {
  kode: true,
  kode_verifikasi: true,
  nama_barang_snap: true,
  status: true,
  anggota: { select: { nama_sesuai_ktp: true, kode_anggota: true } },
};

/** @param {{ jenis: string, cari?: string }} q */
export async function daftarKuitansi({ jenis, cari }, sekarang = new Date()) {
  const kata = cari?.trim().replace(/[%_[]/g, '[$&]');
  const cariT = kata && {
    OR: [{ kode: { contains: kata } }, { anggota: { nama_sesuai_ktp: { contains: kata } } }],
  };
  const cariKw =
    (kata && { OR: [{ kode_kuitansi: { contains: kata } }, { transaksi: cariT }] }) || {};
  const ambil = (j) => jenis === 'semua' || jenis === j;
  const hariIni = hari(sekarang);

  const [surat, bayar, tebus, tebusLama] = await Promise.all([
    ambil('surat')
      ? prisma.transaksiGadai.findMany({
          where: cariT || {},
          orderBy: { tanggal_gadai: 'desc' },
          take: MAKS,
          select: { ...PILIH_T, tanggal_gadai: true, pinjaman_disetujui: true },
        })
      : [],
    ambil('bayar')
      ? prisma.pembayaranBunga.findMany({
          where: cariKw,
          orderBy: { dicatat_pada: 'desc' },
          take: MAKS,
          select: {
            id: true,
            kode_kuitansi: true,
            tanggal_bayar: true,
            dicatat_pada: true,
            bulan_dari: true,
            bulan_sampai: true,
            nominal: true,
            metode: true,
            status: true,
            alasan_batal: true,
            transaksi: { select: PILIH_T },
          },
        })
      : [],
    ambil('tebus')
      ? prisma.penebusan.findMany({
          where: cariKw,
          orderBy: { dicatat_pada: 'desc' },
          take: MAKS,
          select: {
            id: true,
            kode_kuitansi: true,
            tanggal_tebus: true,
            dicatat_pada: true,
            pokok: true,
            bunga: true,
            metode: true,
            status: true,
            alasan_batal: true,
            transaksi: { select: PILIH_T },
          },
        })
      : [],
    // Penebusan sebelum tabel Penebusan ada (data seed/lama): tanpa nomor KW, tidak bisa dibatalkan.
    ambil('tebus')
      ? prisma.transaksiGadai.findMany({
          where: { status: 'ditebus', penebusan: { none: {} }, ...(cariT || {}) },
          orderBy: { tanggal_tebus: 'desc' },
          take: MAKS,
          select: {
            ...PILIH_T,
            tanggal_tebus: true,
            pokok_tebus: true,
            bunga_tebus: true,
            metode_tebus: true,
          },
        })
      : [],
  ]);

  const data = [
    ...surat.map((t) => ({
      jenis: 'surat',
      nomor: t.kode,
      transaksi: t.kode,
      kode_verifikasi: t.kode_verifikasi,
      nama_barang: t.nama_barang_snap,
      anggota: anggotaDari(t),
      nominal: Number(t.pinjaman_disetujui),
      waktu: isoWib(t.tanggal_gadai),
      status: 'aktif',
      bisa_batal: false,
    })),
    ...bayar.map((p) => ({
      jenis: 'bayar',
      id: p.id,
      nomor: p.kode_kuitansi,
      transaksi: p.transaksi.kode,
      kode_verifikasi: p.transaksi.kode_verifikasi,
      nama_barang: p.transaksi.nama_barang_snap,
      anggota: anggotaDari(p.transaksi),
      nominal: Number(p.nominal),
      bulan_dari: p.bulan_dari,
      bulan_sampai: p.bulan_sampai,
      metode: p.metode,
      waktu: isoWib(p.dicatat_pada),
      tanggal_bayar: isoWib(p.tanggal_bayar),
      status: p.status === 'batal' ? 'batal' : 'aktif',
      alasan_batal: p.alasan_batal,
      bisa_batal:
        p.status === 'valid' &&
        p.transaksi.status === 'gadai_aktif' &&
        hari(p.dicatat_pada) === hariIni,
    })),
    ...tebus.map((p) => ({
      jenis: 'tebus',
      id: p.id,
      nomor: p.kode_kuitansi,
      transaksi: p.transaksi.kode,
      kode_verifikasi: p.transaksi.kode_verifikasi,
      nama_barang: p.transaksi.nama_barang_snap,
      anggota: anggotaDari(p.transaksi),
      nominal: Number(p.pokok) + Number(p.bunga),
      pokok: Number(p.pokok),
      bunga: Number(p.bunga),
      metode: p.metode,
      waktu: isoWib(p.dicatat_pada),
      tanggal_tebus: isoWib(p.tanggal_tebus),
      status: p.status === 'batal' ? 'batal' : 'aktif',
      alasan_batal: p.alasan_batal,
      bisa_batal: p.status === 'valid' && hari(p.dicatat_pada) === hariIni,
    })),
    ...tebusLama.map((t) => ({
      jenis: 'tebus',
      nomor: null,
      transaksi: t.kode,
      kode_verifikasi: t.kode_verifikasi,
      nama_barang: t.nama_barang_snap,
      anggota: anggotaDari(t),
      nominal: Number(t.pokok_tebus) + Number(t.bunga_tebus),
      pokok: Number(t.pokok_tebus),
      bunga: Number(t.bunga_tebus),
      metode: t.metode_tebus,
      waktu: isoWib(t.tanggal_tebus),
      tanggal_tebus: isoWib(t.tanggal_tebus),
      status: 'aktif',
      bisa_batal: false,
    })),
  ]
    .sort((a, b) => b.waktu.localeCompare(a.waktu))
    .slice(0, MAKS);
  return data;
}

/** GET /api/v1/kuitansi (pengurus) */
export async function getDaftar(req, res, next) {
  try {
    res.json({ data: await daftarKuitansi(req.validated.query) });
  } catch (err) {
    next(err);
  }
}
