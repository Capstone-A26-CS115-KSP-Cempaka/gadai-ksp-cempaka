import { prisma } from '../../lib/prisma.js';
import { BAGIAN, SEGMEN_KODE, keWib, periode, rfmAnggota } from './analitik.hitung.js';

/**
 * Service analitik: mengambil transaksi, pembayaran bunga valid, dan data anggota (sebelum batas)
 * dari Prisma, mengubahnya ke bentuk baku berwaktu WIB, lalu memanggil analitik.hitung.js.
 * Modul: analitik · Penanggung jawab: Patrich
 */

const keUtc = (w) => new Date(w.getTime() - 7 * 60 * 60 * 1000);

async function ambilTransaksi(sebelum) {
  const baris = await prisma.transaksiGadai.findMany({
    where: { tanggal_gadai: { lt: sebelum } },
    select: {
      id: true,
      kode: true,
      anggota_id: true,
      pinjaman_disetujui: true,
      tanggal_gadai: true,
      tanggal_tebus: true,
      tanggal_lelang: true,
      bunga_tebus: true,
      jenis_barang: { select: { nama: true } },
    },
  });
  return baris.map((t) => ({
    id: t.id,
    kode: t.kode,
    anggota: t.anggota_id,
    jenis: t.jenis_barang.nama,
    pinjaman: Number(t.pinjaman_disetujui),
    gadai: keWib(t.tanggal_gadai),
    tebus: keWib(t.tanggal_tebus),
    lelang: keWib(t.tanggal_lelang),
    bungaTebus: t.bunga_tebus == null ? 0 : Number(t.bunga_tebus),
  }));
}

async function ambilPembayaran(sebelum, kodeTransaksi) {
  const baris = await prisma.pembayaranBunga.findMany({
    where: { status: 'valid', tanggal_bayar: { lt: sebelum } },
    select: { transaksi_id: true, tanggal_bayar: true, bulan_sampai: true, nominal: true },
  });
  return baris
    .filter((b) => kodeTransaksi.has(b.transaksi_id))
    .map((b) => ({
      kode: kodeTransaksi.get(b.transaksi_id),
      bayar: keWib(b.tanggal_bayar),
      bulanSampai: b.bulan_sampai,
      nominal: Number(b.nominal),
    }));
}

// Filter relasi (bukan daftar id) agar tidak terbentur batas ~2.100 parameter SQL Server.
const punyaTransaksiSebelum = (sebelum) => ({
  transaksi: { some: { tanggal_gadai: { lt: sebelum } } },
});

async function ambilAnggota(sebelum) {
  const baris = await prisma.anggota.findMany({
    where: punyaTransaksiSebelum(sebelum),
    select: { id: true, alamat: true },
  });
  return baris.map((a) => ({ anggota: a.id, alamat: a.alamat }));
}

async function ambilProfilAnggota(sebelum) {
  const baris = await prisma.anggota.findMany({
    where: punyaTransaksiSebelum(sebelum),
    select: { id: true, kode_anggota: true, nama_sesuai_ktp: true, nomor_telepon: true },
  });
  return baris.map((a) => ({
    anggota: a.id,
    kode: a.kode_anggota,
    nama: a.nama_sesuai_ktp,
    telepon: a.nomor_telepon,
  }));
}

/**
 * Hitung satu bagian analitik.
 * @param {keyof BAGIAN} bagian mis. 'tunggakan'
 * @param {{ bulan_akhir?: string, jumlah_bulan?: number }} query hasil validasi
 * @param {Date} [sekarang]
 */
export async function analitik(bagian, query = {}, sekarang = new Date()) {
  const { hitung, butuh, bulan, snapshot } = BAGIAN[bagian];
  const p = periode(query.bulan_akhir, snapshot ? bulan : (query.jumlah_bulan ?? bulan), sekarang);
  const sebelum = keUtc(p.sebelum);

  const [transaksi, anggota] = await Promise.all([
    ambilTransaksi(sebelum),
    butuh.includes('anggota') ? ambilAnggota(sebelum) : [],
  ]);
  const pembayaran = butuh.includes('pembayaran')
    ? await ambilPembayaran(sebelum, new Map(transaksi.map((t) => [t.id, t.kode])))
    : [];

  return hitung({ transaksi, pembayaran, anggota }, p);
}

/**
 * Daftar anggota satu segmen RFM per akhir bulan_akhir (periode satu bulan, seperti /rfm).
 * @param {{ segmen: keyof SEGMEN_KODE, bulan_akhir?: string }} query hasil validasi
 */
export async function analitikAnggotaRfm(query, sekarang = new Date()) {
  const p = periode(query.bulan_akhir, BAGIAN.rfm.bulan, sekarang);
  const sebelum = keUtc(p.sebelum);
  const [transaksi, anggota] = await Promise.all([
    ambilTransaksi(sebelum),
    ambilProfilAnggota(sebelum),
  ]);
  return rfmAnggota({ transaksi, anggota }, p, SEGMEN_KODE[query.segmen]);
}

/** Info untuk pilihan periode: bulan gadai paling awal (WIB) dan bulan berjalan (WIB). */
export async function infoAnalitik(sekarang = new Date()) {
  const awal = await prisma.transaksiGadai.aggregate({ _min: { tanggal_gadai: true } });
  const pertama = awal._min.tanggal_gadai;
  return {
    bulan_pertama: pertama ? keWib(pertama).toISOString().slice(0, 7) : null,
    bulan_berjalan: keWib(sekarang).toISOString().slice(0, 7),
  };
}
