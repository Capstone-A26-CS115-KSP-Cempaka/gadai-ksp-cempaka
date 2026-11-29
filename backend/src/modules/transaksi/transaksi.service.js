import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { biayaTebus, bulanTertunggak, bungaBulanan, jatuhTempo } from '../../utils/hitung.js';
import { bacaParameter } from '../katalog/katalog.service.js';
import { tanggalWib } from '../pengajuan/pengajuan.peninjauan.js';
import { perbaruiPrediksi } from '../prediksi/prediksi.service.js';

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

/** Kolom bukti transfer untuk ditampilkan ke pengurus (FR-48). Rekening pengirim tidak ada (BR-26). */
export const PILIH_BUKTI = {
  id: true,
  kode: true,
  jenis: true,
  status: true,
  jumlah_bulan: true,
  bulan_dari: true,
  bulan_sampai: true,
  nominal_tagihan_snap: true,
  nominal_transfer: true,
  tanggal_transfer: true,
  catatan: true,
  berkas_id: true,
  dibuat_pada: true,
  alasan_tolak: true,
  diverifikasi_pada: true,
  rekening_tujuan: { select: { nama_bank: true, nomor_rekening: true, atas_nama: true } },
};

/** Bentuk JSON bukti transfer; `cocok` = nominal transfer sama dengan tagihan (BR-23). */
export const keJsonBukti = (b) => ({
  id: b.id,
  kode: b.kode,
  jenis: b.jenis,
  status: b.status,
  jumlah_bulan: b.jumlah_bulan,
  bulan_dari: b.bulan_dari,
  bulan_sampai: b.bulan_sampai,
  nominal_tagihan: Number(b.nominal_tagihan_snap),
  nominal_transfer: Number(b.nominal_transfer),
  cocok: b.nominal_transfer === b.nominal_tagihan_snap,
  tanggal_transfer: iso(b.tanggal_transfer),
  catatan: b.catatan,
  berkas_id: b.berkas_id,
  diunggah_pada: isoWib(b.dibuat_pada),
  alasan_tolak: b.alasan_tolak,
  diverifikasi_pada: b.diverifikasi_pada ? isoWib(b.diverifikasi_pada) : null,
  rekening_tujuan: {
    bank: b.rekening_tujuan.nama_bank,
    nomor: b.rekening_tujuan.nomor_rekening,
    atas_nama: b.rekening_tujuan.atas_nama,
  },
});

const PILIH = {
  id: true,
  kode: true,
  status: true,
  nama_barang_snap: true,
  deskripsi: true,
  lokasi_barang: true,
  grade_kondisi: true,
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
  tanggal_lelang: true,
  hasil_lelang: true,
  jenis_barang: { select: { nama: true } },
  anggota: { select: { kode_anggota: true, nama_sesuai_ktp: true } },
  pembayaran_bunga: {
    orderBy: [{ tanggal_bayar: 'desc' }, { id: 'desc' }],
    select: {
      id: true,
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
  // BR-24: paling banyak satu bukti Menunggu per transaksi.
  bukti_pembayaran: { where: { status: 'menunggu' }, take: 1, select: PILIH_BUKTI },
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
  const tertunggak = aktif
    ? bulanTertunggak(tanggalWib(t.tanggal_gadai), terbayar, tanggalWib(sekarang))
    : 0;

  return {
    kode: t.kode,
    status: t.status,
    nama_barang: t.nama_barang_snap,
    jenis_barang: t.jenis_barang.nama,
    deskripsi: t.deskripsi,
    lokasi_barang: t.lokasi_barang,
    grade_kondisi: t.grade_kondisi,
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
    lelang:
      t.status === 'dilelang'
        ? rincianLelang(t, terbayar, t.tanggal_lelang, Number(t.hasil_lelang))
        : null,
    bukti_menunggu: t.bukti_pembayaran?.[0] ? keJsonBukti(t.bukti_pembayaran[0]) : null,
    ringkasan: {
      bulan_terbayar: terbayar,
      total_bunga_terbayar: valid.reduce((s, p) => s + Number(p.nominal), 0),
      bulan_tertunggak: tertunggak,
    },
    pembayaran: t.pembayaran_bunga.map((p) => ({
      id: p.id,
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

/** Kolom transaksi yang dibutuhkan simpanBayar/simpanTebus (juga dipakai verifikasi bukti). */
export const PILIH_SIMPAN = {
  id: true,
  kode: true,
  status: true,
  tanggal_gadai: true,
  jatuh_tempo: true,
  pinjaman_disetujui: true,
  bunga_persen: true,
  kode_verifikasi: true,
};

/** Transaksi Gadai Aktif untuk dibayar/ditebus; selain itu 404/409. */
async function transaksiAktif(kode, akibat) {
  const t = await prisma.transaksiGadai.findUnique({ where: { kode }, select: PILIH_SIMPAN });
  if (!t) throw AppError.notFound('Transaksi tidak ditemukan.');
  if (t.status !== 'gadai_aktif')
    throw AppError.conflict(`Transaksi berstatus ${t.status}, ${akibat}.`);
  return t;
}

/**
 * Pencatatan tunai ditolak selama ada bukti transfer Menunggu: kalau tidak, tagihan di bukti jadi
 * basi dan pembayaran bisa tercatat dua kali. Dicek di dalam `tx`, bersama simpanannya.
 */
export async function tanpaBuktiMenunggu(tx, t) {
  // Kunci baris gadai dulu: unggah bukti juga mengunci baris ini, jadi keduanya bergantian.
  await tx.$queryRaw`SELECT id FROM TransaksiGadai WITH (UPDLOCK, ROWLOCK) WHERE id = ${t.id}`;
  const b = await tx.buktiPembayaran.findFirst({
    where: { transaksi_id: t.id, status: 'menunggu' },
    select: { kode: true },
  });
  if (b) {
    throw AppError.conflict(
      `Ada bukti transfer ${b.kode} yang menunggu verifikasi. Terima atau tolak dulu di tab Bukti menunggu.`,
    );
  }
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
export async function bulanTerbayar(db, transaksiId) {
  const { _max } = await db.pembayaranBunga.aggregate({
    where: { transaksi_id: transaksiId, status: 'valid' },
    _max: { bulan_sampai: true },
  });
  return _max.bulan_sampai ?? 0;
}

/** BR-05: pokok + bunga penuh semua bulan belum dibayar sampai bulan berjalan pada `waktu`. */
export function rincianTebus(t, terbayar, waktu) {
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
    await tanpaBuktiMenunggu(tx, t);
    return simpanTebus(tx, t, { waktu, metode: body.metode });
  });
}

/**
 * Inti penebusan di dalam transaksi basis data `tx` (tebus tunai & terima bukti tebus).
 * @param {{ waktu: Date, metode: 'tunai'|'transfer', biayaDiharapkan?: number }} isian
 *   biayaDiharapkan = tagihan snapshot bukti; bila biaya tebus sekarang berbeda → 409.
 */
export async function simpanTebus(tx, t, { waktu, metode, biayaDiharapkan }) {
  const rincian = rincianTebus(t, await bulanTerbayar(tx, t.id), waktu);
  if (biayaDiharapkan != null && biayaDiharapkan !== rincian.biaya_tebus) throw berubah();
  // Syarat status & jatuh tempo lama: tebus/bayar bersamaan → hanya satu yang lolos.
  const { count } = await tx.transaksiGadai.updateMany({
    where: {
      id: t.id,
      status: 'gadai_aktif',
      jatuh_tempo: t.jatuh_tempo,
      pinjaman_disetujui: t.pinjaman_disetujui, // dikoreksi bersamaan → bunga/pokok basi, tolak
    },
    data: {
      status: 'ditebus',
      tanggal_tebus: waktu,
      metode_tebus: metode,
      pokok_tebus: BigInt(rincian.pokok),
      bunga_tebus: BigInt(rincian.bunga),
    },
  });
  if (count === 0) throw berubah();
  return {
    kode: t.kode,
    status: 'ditebus',
    tanggal_tebus: isoWib(waktu),
    metode,
    kode_verifikasi: t.kode_verifikasi,
    ...rincian,
  };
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
  const waktu = waktuSah(body.tanggal_bayar, t, 'tanggal_bayar', 'Tanggal bayar');
  const hasil = await prisma.$transaction(async (tx) => {
    await tanpaBuktiMenunggu(tx, t);
    return simpanBayar(tx, t, { ...body, waktu, penggunaId });
  });
  perbaruiPrediksi(t.id); // FR-19, tidak ditunggu
  return hasil;
}

/**
 * Inti pencatatan bunga di dalam transaksi basis data `tx` (bayar tunai & terima bukti bunga).
 * @param {{ jumlah_bulan: number, waktu: Date, metode: 'tunai'|'transfer', penggunaId: number,
 *   buktiId?: number, bulanDari?: number }} isian bulanDari = bulan pertama menurut bukti;
 *   bila sudah bukan bulan berikutnya yang belum dibayar (mis. sudah dibayar tunai) → 409.
 */
export async function simpanBayar(
  tx,
  t,
  { jumlah_bulan, waktu, metode, penggunaId, buktiId, bulanDari },
) {
  const dari = (await bulanTerbayar(tx, t.id)) + 1;
  if (bulanDari != null && bulanDari !== dari) throw berubah();
  const sampai = dari + jumlah_bulan - 1;
  const tempo = jatuhTempo(tanggalWib(t.tanggal_gadai), sampai);
  const nominal = bungaBulanan(Number(t.pinjaman_disetujui), Number(t.bunga_persen)) * jumlah_bulan;

  // Syarat jatuh tempo lama di WHERE: dua pengurus mencatat bersamaan → hanya satu yang lolos.
  const { count } = await tx.transaksiGadai.updateMany({
    where: {
      id: t.id,
      status: 'gadai_aktif',
      jatuh_tempo: t.jatuh_tempo,
      pinjaman_disetujui: t.pinjaman_disetujui, // dikoreksi bersamaan → bunga/pokok basi, tolak
    },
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
  try {
    await tx.pembayaranBunga.create({
      data: {
        transaksi_id: t.id,
        bukti_id: buktiId ?? null,
        kode_kuitansi: kuitansi,
        tanggal_bayar: waktu,
        bulan_dari: dari,
        bulan_sampai: sampai,
        nominal: BigInt(nominal),
        metode,
        status: 'valid',
        dicatat_oleh: penggunaId,
      },
    });
  } catch (err) {
    if (err.code === 'P2002') throw AppError.conflict('Nomor kuitansi bentrok, silakan coba lagi.');
    throw err;
  }
  return {
    kuitansi,
    kode: t.kode,
    tanggal_bayar: isoWib(waktu),
    bulan_dari: dari,
    bulan_sampai: sampai,
    nominal,
    metode,
    jatuh_tempo: iso(tempo),
  };
}

/**
 * FR-21: kewajiban saat lelang = pokok + bunga bulan tertunggak (jatuh tempo yang sudah lewat)
 * per tanggal lelang; selisih > 0 = kelebihan untuk anggota, < 0 = kekurangan.
 */
export function rincianLelang(t, terbayar, waktu, hasil) {
  const pokok = Number(t.pinjaman_disetujui);
  const tertunggak = bulanTertunggak(tanggalWib(t.tanggal_gadai), terbayar, tanggalWib(waktu));
  const bunga = tertunggak * bungaBulanan(pokok, Number(t.bunga_persen));
  return {
    tanggal_lelang: isoWib(waktu),
    hasil_lelang: hasil,
    pokok,
    bulan_tertunggak: tertunggak,
    bunga_tertunggak: bunga,
    kewajiban: pokok + bunga,
    selisih: hasil - (pokok + bunga),
  };
}

/**
 * Tandai barang dilelang (FR-21, BR-04). Hanya Gadai Aktif yang Siap lelang pada tanggal lelang:
 * tertunggak ≥ batas_lelang_bulan dan tidak ada bukti transfer Menunggu (BR-25).
 * Status, tanggal & hasil lelang, dan jejak audit disimpan dalam satu transaksi basis data.
 * @param {{ id: number, ip: string }} pelaku pengurus
 * @param {{ tanggal_lelang: string, hasil_lelang: number }} body
 * @throws {AppError} 404; 400 tanggal tidak setelah jatuh tempo; 409 belum siap lelang / bukti menunggu / bentrok
 */
export async function lelangTransaksi(pelaku, kode, { tanggal_lelang, hasil_lelang }) {
  const t = await transaksiAktif(kode, 'tidak bisa dilelang');
  if (tanggal_lelang <= iso(t.jatuh_tempo)) {
    throw AppError.badRequest('Data yang dikirim belum sesuai.', [
      {
        field: 'tanggal_lelang',
        message: `Tanggal lelang harus setelah jatuh tempo ${iso(t.jatuh_tempo)}.`,
      },
    ]);
  }
  const { batas_lelang_bulan: batas } = await bacaParameter(['batas_lelang_bulan']);
  const waktu = waktuBayar(tanggal_lelang, new Date());

  return prisma.$transaction(async (tx) => {
    await tanpaBuktiMenunggu(tx, t);
    const rincian = rincianLelang(t, await bulanTerbayar(tx, t.id), waktu, hasil_lelang);
    if (rincian.bulan_tertunggak < batas) {
      throw AppError.conflict(
        `Belum siap lelang: tertunggak ${rincian.bulan_tertunggak} bulan per ${tanggal_lelang}, minimal ${batas} bulan.`,
      );
    }
    // Syarat status & jatuh tempo lama di WHERE: bayar/tebus/lelang bersamaan → hanya satu lolos.
    const { count } = await tx.transaksiGadai.updateMany({
      where: {
        id: t.id,
        status: 'gadai_aktif',
        jatuh_tempo: t.jatuh_tempo,
        pinjaman_disetujui: t.pinjaman_disetujui, // dikoreksi bersamaan → bunga/pokok basi, tolak
      },
      data: { status: 'dilelang', tanggal_lelang: waktu, hasil_lelang: BigInt(hasil_lelang) },
    });
    if (count === 0) throw berubah();
    await tx.jejakAudit.create({
      data: {
        entitas: 'TransaksiGadai',
        entitas_id: t.id,
        aksi: 'lelang',
        nilai_lama: JSON.stringify({ status: 'gadai_aktif' }),
        nilai_baru: JSON.stringify({ status: 'dilelang', ...rincian }),
        pelaku_id: pelaku.id,
        ip: pelaku.ip,
      },
    });
    return { kode: t.kode, status: 'dilelang', ...rincian };
  });
}

/**
 * Batalkan pembayaran bunga yang salah dicatat (FR-16). Baris tidak dihapus: status → batal +
 * alasan, jatuh tempo mundur, dan tercatat di jejak audit, semua dalam satu transaksi basis data.
 * Hanya pembayaran valid terakhir: bulan terbayar = bulan_sampai terbesar, jadi membatalkan yang
 * di tengah akan meninggalkan bulan kosong dan jatuh tempo jadi salah.
 * @param {{ id: number, ip: string }} pelaku pengurus
 * @throws {AppError} 404; 409 bukan Gadai Aktif, sudah batal, bukan yang terakhir, bukti menunggu, bentrok
 */
export async function batalkanPembayaran(pelaku, kode, id, alasan) {
  const t = await transaksiAktif(kode, 'pembayaran tidak bisa dibatalkan');
  const hasil = await prisma.$transaction(async (tx) => {
    await tanpaBuktiMenunggu(tx, t);
    const p = await tx.pembayaranBunga.findFirst({
      where: { id, transaksi_id: t.id },
      select: { id: true, kode_kuitansi: true, bulan_dari: true, bulan_sampai: true, status: true },
    });
    if (!p) throw AppError.notFound('Pembayaran tidak ditemukan di transaksi ini.');
    if (p.status === 'batal') throw AppError.conflict('Pembayaran ini sudah dibatalkan.');
    const terakhir = await tx.pembayaranBunga.findFirst({
      where: { transaksi_id: t.id, status: 'valid' },
      orderBy: { bulan_sampai: 'desc' },
      select: { id: true, kode_kuitansi: true },
    });
    if (terakhir.id !== p.id) {
      throw AppError.conflict(`Batalkan pembayaran terbaru dulu (${terakhir.kode_kuitansi}).`);
    }

    const tempo = jatuhTempo(tanggalWib(t.tanggal_gadai), p.bulan_dari - 1);
    // Syarat status & jatuh tempo lama di WHERE: batal ganda / bayar bersamaan → hanya satu lolos.
    const batal = await tx.pembayaranBunga.updateMany({
      where: { id, status: 'valid' },
      data: { status: 'batal', alasan_batal: alasan },
    });
    const mundur = await tx.transaksiGadai.updateMany({
      where: {
        id: t.id,
        status: 'gadai_aktif',
        jatuh_tempo: t.jatuh_tempo,
        pinjaman_disetujui: t.pinjaman_disetujui, // dikoreksi bersamaan → bunga/pokok basi, tolak
      },
      data: { jatuh_tempo: tempo },
    });
    if (batal.count === 0 || mundur.count === 0) throw berubah();

    await tx.jejakAudit.create({
      data: {
        entitas: 'PembayaranBunga',
        entitas_id: id,
        aksi: 'batal',
        nilai_lama: JSON.stringify({ status: 'valid', jatuh_tempo: iso(t.jatuh_tempo) }),
        nilai_baru: JSON.stringify({
          status: 'batal',
          alasan_batal: alasan,
          jatuh_tempo: iso(tempo),
        }),
        pelaku_id: pelaku.id,
        ip: pelaku.ip,
      },
    });
    return {
      id,
      kuitansi: p.kode_kuitansi,
      status: 'batal',
      alasan_batal: alasan,
      bulan_dari: p.bulan_dari,
      bulan_sampai: p.bulan_sampai,
      jatuh_tempo: iso(tempo),
    };
  });
  perbaruiPrediksi(t.id); // FR-19, tidak ditunggu
  return hasil;
}
