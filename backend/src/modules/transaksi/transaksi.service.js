import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { bulanBerjalan, bungaBulanan, jatuhTempo } from '../../utils/hitung.js';
import { tanggalWib } from '../pengajuan/pengajuan.peninjauan.js';

/**
 * Pembayaran bunga & riwayat transaksi gadai (FR-13, FR-14, BR-02, BR-03, BR-09).
 * Penanggung jawab: Daniel.
 */

const JAM_WIB = 7 * 3600_000;
const iso = (d) => d.toISOString().slice(0, 10);

/** Jam dibaca dalam WIB: "YYYY-MM-DDTHH:mm:ss+07:00". */
const isoWib = (w) => `${new Date(w.getTime() + JAM_WIB).toISOString().slice(0, 19)}+07:00`;

/**
 * Waktu pembayaran: hari ini → saat ini; tanggal lampau → pukul 00.00 WIB tanggal itu.
 * @param {string|undefined} tanggal 'YYYY-MM-DD'
 * @param {Date} sekarang
 */
export function waktuBayar(tanggal, sekarang) {
  if (!tanggal || tanggal === iso(tanggalWib(sekarang))) return sekarang;
  return new Date(Date.parse(`${tanggal}T00:00:00Z`) - JAM_WIB);
}

/** Kuitansi KW-YYMMDD-NNN, urut per tanggal bayar (WIB). */
export const awalanKuitansi = (waktu) =>
  `KW-${iso(tanggalWib(waktu)).slice(2).replaceAll('-', '')}-`;
export const kuitansiBerikutnya = (awalan, terakhir) =>
  `${awalan}${String(terakhir ? Number(terakhir.slice(awalan.length)) + 1 : 1).padStart(3, '0')}`;

const PILIH = {
  id: true,
  kode: true,
  status: true,
  nama_barang_snap: true,
  deskripsi: true,
  lokasi_barang: true,
  pinjaman_disetujui: true,
  bunga_persen: true,
  bunga_per_bulan: true,
  tanggal_gadai: true,
  jatuh_tempo: true,
  tanggal_tebus: true,
  jenis_barang: { select: { nama: true } },
  anggota: { select: { kode_anggota: true, nama_sesuai_ktp: true } },
  pembayaran_bunga: {
    orderBy: [{ tanggal_bayar: 'desc' }, { id: 'desc' }],
    select: {
      kode_kuitansi: true,
      tanggal_bayar: true,
      bulan_dari: true,
      bulan_sampai: true,
      nominal: true,
      metode: true,
      status: true,
      alasan_batal: true,
      pencatat: { select: { username: true } },
    },
  },
};

/**
 * Detail transaksi + riwayat pembayaran + ringkasan bunga (FR-14).
 * Pembayaran berstatus batal tetap tampil tetapi tidak dihitung.
 * @param {string} kode GD-YYMM-NNNN
 * @param {Date} [sekarang]
 */
export async function detailTransaksi(kode, sekarang = new Date()) {
  const t = await prisma.transaksiGadai.findUnique({ where: { kode }, select: PILIH });
  if (!t) throw AppError.notFound('Transaksi tidak ditemukan.');

  const valid = t.pembayaran_bunga.filter((p) => p.status === 'valid');
  const terbayar = Math.max(0, ...valid.map((p) => p.bulan_sampai));
  const aktif = t.status === 'gadai_aktif';
  // Bulan yang jatuh temponya sudah lewat tetapi belum dibayar.
  const tertunggak = aktif
    ? Math.max(0, bulanBerjalan(tanggalWib(t.tanggal_gadai), tanggalWib(sekarang)) - 1 - terbayar)
    : 0;

  return {
    kode: t.kode,
    status: t.status,
    nama_barang: t.nama_barang_snap,
    jenis_barang: t.jenis_barang.nama,
    deskripsi: t.deskripsi,
    lokasi_barang: t.lokasi_barang,
    anggota: { kode_anggota: t.anggota.kode_anggota, nama: t.anggota.nama_sesuai_ktp },
    pinjaman: Number(t.pinjaman_disetujui),
    bunga_persen: Number(t.bunga_persen),
    bunga_per_bulan: Number(t.bunga_per_bulan),
    tanggal_gadai: iso(tanggalWib(t.tanggal_gadai)),
    jatuh_tempo: iso(t.jatuh_tempo),
    tanggal_tebus: t.tanggal_tebus ? iso(tanggalWib(t.tanggal_tebus)) : null,
    ringkasan: {
      bulan_terbayar: terbayar,
      total_bunga_terbayar: valid.reduce((s, p) => s + Number(p.nominal), 0),
      bulan_tertunggak: tertunggak,
    },
    pembayaran: t.pembayaran_bunga.map((p) => ({
      kuitansi: p.kode_kuitansi,
      tanggal_bayar: isoWib(p.tanggal_bayar),
      bulan_dari: p.bulan_dari,
      bulan_sampai: p.bulan_sampai,
      nominal: Number(p.nominal),
      metode: p.metode,
      status: p.status,
      alasan_batal: p.alasan_batal,
      dicatat_oleh: p.pencatat.username,
    })),
  };
}

const berubah = () =>
  AppError.conflict('Data transaksi baru saja berubah. Muat ulang lalu coba lagi.');

/**
 * Catat pembayaran bunga beberapa bulan sekaligus (bayar di muka boleh, BR-03).
 * Pembayaran + jatuh tempo baru disimpan dalam satu transaksi basis data.
 * @param {number} penggunaId pengurus pencatat
 * @param {string} kode GD-YYMM-NNNN
 * @param {{ jumlah_bulan: number, tanggal_bayar?: string, metode: 'tunai'|'transfer' }} body
 * @throws {AppError} 404, 409 bukan Gadai Aktif / bentrok, 400 tanggal sebelum gadai
 */
export async function catatPembayaran(penggunaId, kode, body) {
  const t = await prisma.transaksiGadai.findUnique({
    where: { kode },
    select: {
      id: true,
      status: true,
      tanggal_gadai: true,
      jatuh_tempo: true,
      pinjaman_disetujui: true,
      bunga_persen: true,
    },
  });
  if (!t) throw AppError.notFound('Transaksi tidak ditemukan.');
  if (t.status !== 'gadai_aktif') {
    throw AppError.conflict(
      `Transaksi berstatus ${t.status}, pembayaran bunga tidak bisa dicatat.`,
    );
  }

  const waktu = waktuBayar(body.tanggal_bayar, new Date());
  const tanggalGadai = tanggalWib(t.tanggal_gadai);
  if (tanggalWib(waktu) < tanggalGadai) {
    throw AppError.badRequest('Data yang dikirim belum sesuai.', [
      {
        field: 'tanggal_bayar',
        message: `Tanggal bayar tidak boleh sebelum tanggal gadai ${iso(tanggalGadai)}.`,
      },
    ]);
  }
  const nominal =
    bungaBulanan(Number(t.pinjaman_disetujui), Number(t.bunga_persen)) * body.jumlah_bulan;

  try {
    return await prisma.$transaction(async (tx) => {
      const { _max } = await tx.pembayaranBunga.aggregate({
        where: { transaksi_id: t.id, status: 'valid' },
        _max: { bulan_sampai: true },
      });
      const dari = (_max.bulan_sampai ?? 0) + 1;
      const sampai = dari + body.jumlah_bulan - 1;
      const tempo = jatuhTempo(tanggalGadai, sampai);

      // Syarat jatuh tempo lama di WHERE: dua pengurus mencatat bersamaan → hanya satu yang lolos.
      const { count } = await tx.transaksiGadai.updateMany({
        where: { id: t.id, status: 'gadai_aktif', jatuh_tempo: t.jatuh_tempo },
        data: { jatuh_tempo: tempo },
      });
      if (count === 0) throw berubah();

      const awalan = awalanKuitansi(waktu);
      const terakhir = await tx.pembayaranBunga.findFirst({
        where: { kode_kuitansi: { startsWith: awalan } },
        orderBy: { kode_kuitansi: 'desc' },
        select: { kode_kuitansi: true },
      });
      const kuitansi = kuitansiBerikutnya(awalan, terakhir?.kode_kuitansi ?? null);
      await tx.pembayaranBunga.create({
        data: {
          transaksi_id: t.id,
          kode_kuitansi: kuitansi,
          tanggal_bayar: waktu,
          bulan_dari: dari,
          bulan_sampai: sampai,
          nominal: BigInt(nominal),
          metode: body.metode,
          status: 'valid',
          dicatat_oleh: penggunaId,
        },
      });
      return {
        kuitansi,
        kode,
        tanggal_bayar: isoWib(waktu),
        bulan_dari: dari,
        bulan_sampai: sampai,
        nominal,
        metode: body.metode,
        jatuh_tempo: iso(tempo),
      };
    });
  } catch (err) {
    if (err.code === 'P2002') throw AppError.conflict('Nomor kuitansi bentrok, silakan coba lagi.');
    throw err;
  }
}
