import { prisma } from '../../lib/prisma.js';
import { bacaParameter } from '../katalog/katalog.service.js';
import { BAGIAN, SEGMEN_KODE, kecamatan, keWib, periode, rfmAnggota } from './analitik.hitung.js';
import { BAGIAN_RINCIAN, pernahTelat, rincian } from './analitik.rincian.js';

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

// Rincian dengan kolom "Pernah telat" (gadai menunggak).
const DENGAN_RIWAYAT = ['tunggakan', 'lama-tunggakan', 'wilayah'];

/**
 * Rincian satu grafik untuk pop-up drill-down: satu halaman baris (maks. 20) beserta jumlah total
 * dan ringkasan. Semua baris dihitung lalu dipotong di sini; data pribadi (nama, telepon, nama
 * barang) hanya diambil untuk baris di halaman itu.
 * @param {{ bagian: string, bulan_akhir?: string, jumlah_bulan?: number, tampilan?: string,
 *   filter?: string, halaman: number, per_halaman: number }} query hasil validasi
 */
export async function analitikRincian(query, sekarang = new Date()) {
  const { bagian, halaman, per_halaman: per } = query;
  const { bulan, snapshot, anggota: butuhAnggota } = BAGIAN_RINCIAN[bagian];
  const p = periode(query.bulan_akhir, snapshot ? bulan : (query.jumlah_bulan ?? bulan), sekarang);
  const sebelum = keUtc(p.sebelum);

  const [transaksi, anggota, { batas_lelang_bulan: batasLelang }] = await Promise.all([
    ambilTransaksi(sebelum),
    butuhAnggota ? ambilAnggota(sebelum) : [],
    bacaParameter(['batas_lelang_bulan']),
  ]);
  const pembayaran = await ambilPembayaran(sebelum, new Map(transaksi.map((t) => [t.id, t.kode])));
  const data = { transaksi, pembayaran, anggota };
  const { baris, ...hasil } = rincian(bagian, data, p, {
    tampilan: query.tampilan,
    filter: query.filter || null,
    batasLelang,
  });
  const potong = baris.slice((halaman - 1) * per, halaman * per);
  return {
    ...hasil,
    jumlah: baris.length,
    halaman,
    per_halaman: per,
    baris: await lengkapi(potong, DENGAN_RIWAYAT.includes(bagian) && pernahTelat(data, p, potong)),
  };
}

/** Tambah nama barang, taksiran, dan profil anggota (nama, telepon, kecamatan) ke satu halaman. */
async function lengkapi(baris, telat) {
  const profil = { kode_anggota: true, nama_sesuai_ktp: true, nomor_telepon: true, alamat: true };
  const keAnggota = (a) =>
    a && {
      kode_anggota: a.kode_anggota,
      nama: a.nama_sesuai_ktp,
      nomor_telepon: a.nomor_telepon,
      kecamatan: kecamatan(a.alamat),
    };
  if (!baris[0] || (!baris[0].kode && !baris[0].anggota)) return baris; // sesi & minggu
  if (!baris[0].kode) {
    const peta = new Map(
      (
        await prisma.anggota.findMany({
          where: { id: { in: baris.map((b) => b.anggota) } },
          select: { id: true, ...profil },
        })
      ).map((a) => [a.id, a]),
    );
    return baris.map(({ anggota, ...b }) => ({ ...b, ...keAnggota(peta.get(anggota)) }));
  }
  const peta = new Map(
    (
      await prisma.transaksiGadai.findMany({
        where: { kode: { in: baris.map((b) => b.kode) } },
        select: {
          kode: true,
          nama_barang_snap: true,
          estimasi_taksiran: true,
          anggota: { select: profil },
        },
      })
    ).map((t) => [t.kode, t]),
  );
  return baris.map(({ anggota: _anggota, ...b }) => {
    const t = peta.get(b.kode);
    return {
      ...b,
      nama_barang: t?.nama_barang_snap ?? null,
      taksiran: t ? Number(t.estimasi_taksiran) : null,
      ...keAnggota(t?.anggota),
      ...(telat && { pernah_telat: telat.has(b.kode) }),
    };
  });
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
