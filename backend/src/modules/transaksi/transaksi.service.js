import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { biayaTebus, bulanBerjalan, bungaBulanan, jatuhTempo } from '../../utils/hitung.js';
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
  metode_tebus: true,
  pokok_tebus: true,
  bunga_tebus: true,
  kode_verifikasi: true,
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
    kode_verifikasi: t.kode_verifikasi,
    // Rincian penebusan yang tersimpan, untuk mencetak ulang kuitansi penebusan.
    tebus:
      t.status === 'ditebus'
        ? {
            tanggal_tebus: isoWib(t.tanggal_tebus),
            metode: t.metode_tebus,
            pokok: Number(t.pokok_tebus),
            bunga: Number(t.bunga_tebus),
            biaya_tebus: Number(t.pokok_tebus) + Number(t.bunga_tebus),
          }
        : null,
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

/** Transaksi Gadai Aktif untuk dibayar/ditebus; selain itu 404/409. */
async function transaksiAktif(kode, akibat) {
  const t = await prisma.transaksiGadai.findUnique({
    where: { kode },
    select: {
      id: true,
      status: true,
      tanggal_gadai: true,
      jatuh_tempo: true,
      pinjaman_disetujui: true,
      bunga_persen: true,
      kode_verifikasi: true,
    },
  });
  if (!t) throw AppError.notFound('Transaksi tidak ditemukan.');
  if (t.status !== 'gadai_aktif')
    throw AppError.conflict(`Transaksi berstatus ${t.status}, ${akibat}.`);
  return t;
}

/** Waktu dari tanggal isian; tanggal sebelum tanggal gadai ditolak (400 di `field`). */
function waktuSah(tanggal, t, field, label) {
  const waktu = waktuBayar(tanggal, new Date());
  const tanggalGadai = tanggalWib(t.tanggal_gadai);
  if (tanggalWib(waktu) < tanggalGadai) {
    throw AppError.badRequest('Data yang dikirim belum sesuai.', [
      { field, message: `${label} tidak boleh sebelum tanggal gadai ${iso(tanggalGadai)}.` },
    ]);
  }
  return waktu;
}

/** Bulan bunga terbesar yang sudah dibayar (pembayaran batal tidak dihitung). */
async function bulanTerbayar(db, transaksiId) {
  const { _max } = await db.pembayaranBunga.aggregate({
    where: { transaksi_id: transaksiId, status: 'valid' },
    _max: { bulan_sampai: true },
  });
  return _max.bulan_sampai ?? 0;
}

/** BR-05: pokok + bunga penuh semua bulan belum dibayar sampai bulan berjalan pada `waktu`. */
function rincianTebus(t, terbayar, waktu) {
  const pokok = Number(t.pinjaman_disetujui);
  const bungaPersen = Number(t.bunga_persen);
  const { bulan_tertunggak, biaya } = biayaTebus({
    pinjaman: pokok,
    bungaPersen,
    tanggalGadai: tanggalWib(t.tanggal_gadai),
    hari: tanggalWib(waktu),
    bulanTerbayar: terbayar,
  });
  return {
    pokok,
    bulan_terbayar: terbayar,
    bulan_belum_dibayar: bulan_tertunggak,
    bunga_per_bulan: bungaBulanan(pokok, bungaPersen),
    bunga: biaya - pokok,
    biaya_tebus: biaya,
  };
}

/**
 * Rincian biaya tebus pada tanggal tertentu, ditampilkan sebelum konfirmasi (FR-15, BR-05).
 * @param {string} kode GD-YYMM-NNNN
 * @param {string} [tanggal] 'YYYY-MM-DD'; kosong = hari ini
 */
export async function tagihanTebus(kode, tanggal) {
  const t = await transaksiAktif(kode, 'tidak ada tagihan tebus');
  const waktu = waktuSah(tanggal, t, 'tanggal', 'Tanggal');
  return {
    kode,
    jenis: 'tebus',
    tanggal: iso(tanggalWib(waktu)),
    ...rincianTebus(t, await bulanTerbayar(prisma, t.id), waktu),
  };
}

/**
 * Tandai Ditebus (FR-15). Biaya dihitung ulang di sini; bunga bulan yang belum dibayar disimpan
 * di bunga_tebus (bukan baris PembayaranBunga) agar analitik pendapatan tidak menghitung dua kali.
 * @param {string} kode GD-YYMM-NNNN
 * @param {{ tanggal_tebus?: string, metode: 'tunai'|'transfer' }} body
 * @throws {AppError} 404, 409 bukan Gadai Aktif / bentrok, 400 tanggal sebelum gadai
 */
export async function tebusTransaksi(kode, body) {
  const t = await transaksiAktif(kode, 'tidak bisa ditebus');
  // CHECK basis data: tanggal_tebus >= tanggal_gadai (jam), walau tanggal tebus = tanggal gadai.
  const waktu = new Date(
    Math.max(waktuSah(body.tanggal_tebus, t, 'tanggal_tebus', 'Tanggal tebus'), t.tanggal_gadai),
  );

  return prisma.$transaction(async (tx) => {
    const rincian = rincianTebus(t, await bulanTerbayar(tx, t.id), waktu);
    // Syarat status & jatuh tempo lama: tebus/bayar bersamaan → hanya satu yang lolos.
    const { count } = await tx.transaksiGadai.updateMany({
      where: { id: t.id, status: 'gadai_aktif', jatuh_tempo: t.jatuh_tempo },
      data: {
        status: 'ditebus',
        tanggal_tebus: waktu,
        metode_tebus: body.metode,
        pokok_tebus: BigInt(rincian.pokok),
        bunga_tebus: BigInt(rincian.bunga),
      },
    });
    if (count === 0) throw berubah();
    return {
      kode,
      status: 'ditebus',
      tanggal_tebus: isoWib(waktu),
      metode: body.metode,
      kode_verifikasi: t.kode_verifikasi,
      ...rincian,
    };
  });
}

/**
 * Catat pembayaran bunga beberapa bulan sekaligus (bayar di muka boleh, BR-03).
 * Pembayaran + jatuh tempo baru disimpan dalam satu transaksi basis data.
 * @param {number} penggunaId pengurus pencatat
 * @param {string} kode GD-YYMM-NNNN
 * @param {{ jumlah_bulan: number, tanggal_bayar?: string, metode: 'tunai'|'transfer' }} body
 * @throws {AppError} 404, 409 bukan Gadai Aktif / bentrok, 400 tanggal sebelum gadai
 */
export async function catatPembayaran(penggunaId, kode, body) {
  const t = await transaksiAktif(kode, 'pembayaran bunga tidak bisa dicatat');
  const tanggalGadai = tanggalWib(t.tanggal_gadai);
  const waktu = waktuSah(body.tanggal_bayar, t, 'tanggal_bayar', 'Tanggal bayar');
  const nominal =
    bungaBulanan(Number(t.pinjaman_disetujui), Number(t.bunga_persen)) * body.jumlah_bulan;

  try {
    return await prisma.$transaction(async (tx) => {
      const dari = (await bulanTerbayar(tx, t.id)) + 1;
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
