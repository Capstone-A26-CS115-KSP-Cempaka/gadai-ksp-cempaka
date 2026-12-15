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

/**
 * Nomor kuitansi berikutnya, dibuat server di dalam `tx` setelah data tersimpan. Bayar bunga dan
 * tebus berbagi urutan KW-YYMMDD-NNN. Unik hanya dijaga per tabel, jadi pembuatan nomor dikunci
 * (sp_getapplock, lepas saat transaksi selesai): bayar & tebus bersamaan tidak mendapat nomor kembar.
 */
async function nomorKuitansi(tx, waktu) {
  await tx.$executeRaw`EXEC sp_getapplock @Resource = 'nomor_kuitansi', @LockMode = 'Exclusive', @LockOwner = 'Transaction', @LockTimeout = 10000`;
  const awalan = awalanKuitansi(waktu);
  const cari = {
    where: { kode_kuitansi: { startsWith: awalan } },
    orderBy: { kode_kuitansi: 'desc' },
    select: { kode_kuitansi: true },
  };
  const [bayar, tebus] = await Promise.all([
    tx.pembayaranBunga.findFirst(cari),
    tx.penebusan.findFirst(cari),
  ]);
  const terakhir = [bayar?.kode_kuitansi, tebus?.kode_kuitansi].filter(Boolean).sort().pop();
  return kuitansiBerikutnya(awalan, terakhir ?? null);
}

/** Jejak audit aksi uang (simpan, verifikasi, tolak, batal): siapa, kapan, sebelum/sesudah, alasan. */
export const catatAudit = (tx, pelaku, entitas, entitasId, aksi, lama, baru) =>
  tx.jejakAudit.create({
    data: {
      entitas,
      entitas_id: entitasId,
      aksi,
      nilai_lama: lama == null ? null : JSON.stringify(lama),
      nilai_baru: JSON.stringify(baru),
      pelaku_id: pelaku.id,
      ip: pelaku.ip ?? '',
    },
  });

const rupiah = (n) => `Rp${n.toLocaleString('id-ID')}`;

/** Nominal dari klien harus sama dengan hitungan server; tunai: uang diterima ≥ tagihan (tanpa cicil). */
function cocokkanNominal(tagihan, { nominal, uang_diterima: uang }) {
  if (nominal !== tagihan) {
    throw AppError.conflict(
      `Nominal ${rupiah(nominal)} tidak sama dengan tagihan ${rupiah(tagihan)}. Muat ulang lalu coba lagi.`,
    );
  }
  if (uang != null && uang < tagihan) {
    throw AppError.badRequest('Data yang dikirim belum sesuai.', [
      {
        field: 'uang_diterima',
        message: `Uang diterima kurang ${rupiah(tagihan - uang)}. Pembayaran sebagian tidak diterima.`,
      },
    ]);
  }
  return uang == null ? null : uang - tagihan;
}

/** Hari kalender WIB yang sama (pembatalan hanya di hari pencatatan). */
const hariIni = (waktu, sekarang = new Date()) =>
  iso(tanggalWib(waktu)) === iso(tanggalWib(sekarang));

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
  nama_pengirim: true,
  no_referensi: true,
  sumber: true,
  mutasi_dikonfirmasi: true,
  jam_mutasi: true,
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
  nama_pengirim: b.nama_pengirim,
  no_referensi: b.no_referensi,
  sumber: b.sumber,
  mutasi_dikonfirmasi: b.mutasi_dikonfirmasi,
  jam_mutasi: b.jam_mutasi,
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
  tanggal_masuk_lelang: true,
  tanggal_lelang: true,
  hasil_lelang: true,
  jumlah: true,
  persen_snap: true,
  nilai_acuan_snap: true,
  estimasi_taksiran: true,
  pinjaman_diminta: true,
  jenis_barang: { select: { nama: true } },
  anggota: { select: { kode_anggota: true, nama_sesuai_ktp: true } },
  pengajuan: { select: { kode: true } },
  pembuat: { select: { username: true } },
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
  penebusan: {
    where: { status: 'valid' },
    take: 1,
    select: { kode_kuitansi: true, pencatat: { select: { username: true } } },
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
  // Barang yang sedang dilelang tetap menambah bunga tertunggak sampai terjual.
  const tertunggak =
    aktif || t.status === 'dilelang'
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
    jumlah: Number(t.jumlah),
    persen_pinjaman: Number(t.persen_snap),
    nilai_acuan: Number(t.nilai_acuan_snap),
    estimasi_taksiran: Number(t.estimasi_taksiran),
    pinjaman_diminta: Number(t.pinjaman_diminta),
    kode_pengajuan: t.pengajuan?.kode ?? null,
    dibuat_oleh: t.pembuat?.username ?? null,
    anggota: { kode_anggota: t.anggota.kode_anggota, nama: t.anggota.nama_sesuai_ktp },
    pinjaman: Number(t.pinjaman_disetujui),
    // Pokok + bunga belum dibayar per hari ini (sama dengan biaya tebus); null bila bukan Gadai Aktif.
    sisa_tagihan: aktif ? rincianTebus(t, terbayar, sekarang).biaya_tebus : null,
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
            kuitansi: t.penebusan?.[0]?.kode_kuitansi ?? null,
            dicatat_oleh: t.penebusan?.[0]?.pencatat?.username ?? null,
          }
        : null,
    tanggal_masuk_lelang: t.tanggal_masuk_lelang ? isoWib(t.tanggal_masuk_lelang) : null,
    // Terjual: rincian per tanggal terjual. Dilelang: kewajiban per hari ini, hasil belum ada.
    lelang:
      t.status === 'terjual'
        ? {
            ...rincianLelang(t, terbayar, t.tanggal_lelang, Number(t.hasil_lelang)),
            tanggal_masuk_lelang: t.tanggal_masuk_lelang ? isoWib(t.tanggal_masuk_lelang) : null,
          }
        : t.status === 'dilelang'
          ? {
              ...rincianLelang(t, terbayar, sekarang, null),
              tanggal_masuk_lelang: isoWib(t.tanggal_masuk_lelang),
            }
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
      `Ada bukti transfer ${b.kode} yang menunggu verifikasi. Terima atau tolak dulu di tab Verifikasi transfer.`,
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
export async function tagihanTebus(kode, tanggal, jumlahBulan = 1) {
  const t = await transaksiAktif(kode, 'tidak ada tagihan tebus');
  const waktu = waktuSah(tanggal, t, 'tanggal', 'Tanggal');
  const terbayar = await bulanTerbayar(prisma, t.id);
  const bunga = rincianBunga(t, terbayar, jumlahBulan);
  return {
    kode,
    jenis: 'tebus',
    tanggal: iso(tanggalWib(waktu)),
    ...rincianTebus(t, terbayar, waktu),
    // Pratinjau bayar bunga (P2–P4): nominal & jatuh tempo baru dari server, bukan dari klien.
    bayar_bunga: { ...bunga, jatuh_tempo_baru: iso(bunga.jatuh_tempo_baru) },
  };
}

/**
 * Tandai Ditebus (FR-15). Biaya dihitung ulang di sini dan harus sama dengan `nominal` klien;
 * bunga bulan yang belum dibayar disimpan di bunga_tebus (bukan baris PembayaranBunga) agar
 * analitik pendapatan tidak menghitung dua kali. Kuitansi di tabel Penebusan.
 * @param {{ id: number, ip: string }} pelaku pengurus
 * @param {string} kode GD-YYMM-NNNN
 * @param {{ tanggal_tebus?: string, nominal: number, uang_diterima?: number }} body
 * @throws {AppError} 404, 409 bukan Gadai Aktif / bentrok / nominal beda, 400 tanggal / uang kurang
 */
export async function tebusTransaksi(pelaku, kode, body) {
  const t = await transaksiAktif(kode, 'tidak bisa ditebus');
  // CHECK basis data: tanggal_tebus >= tanggal_gadai (jam), walau tanggal tebus = tanggal gadai.
  const waktu = new Date(
    Math.max(waktuSah(body.tanggal_tebus, t, 'tanggal_tebus', 'Tanggal tebus'), t.tanggal_gadai),
  );

  return prisma.$transaction(async (tx) => {
    await tanpaBuktiMenunggu(tx, t);
    const rincian = rincianTebus(t, await bulanTerbayar(tx, t.id), waktu);
    const kembalian = cocokkanNominal(rincian.biaya_tebus, body);
    const hasil = await simpanTebus(tx, t, { waktu, metode: 'tunai', pelaku });
    return { ...hasil, uang_diterima: body.uang_diterima ?? null, kembalian };
  });
}

/**
 * Inti penebusan di dalam transaksi basis data `tx` (tebus tunai & terima bukti tebus).
 * @param {{ waktu: Date, metode: 'tunai'|'transfer', pelaku: { id: number, ip: string },
 *   biayaDiharapkan?: number, buktiId?: number }} isian
 *   biayaDiharapkan = tagihan snapshot bukti; bila biaya tebus sekarang berbeda → 409.
 */
export async function simpanTebus(tx, t, { waktu, metode, pelaku, biayaDiharapkan, buktiId }) {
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

  const kuitansi = await nomorKuitansi(tx, waktu);
  let tebus;
  try {
    tebus = await tx.penebusan.create({
      data: {
        transaksi_id: t.id,
        bukti_id: buktiId ?? null,
        kode_kuitansi: kuitansi,
        tanggal_tebus: waktu,
        pokok: BigInt(rincian.pokok),
        bunga: BigInt(rincian.bunga),
        metode,
        status: 'valid',
        dicatat_oleh: pelaku.id,
      },
      select: { id: true },
    });
  } catch (err) {
    if (err.code === 'P2002') throw AppError.conflict('Nomor kuitansi bentrok, silakan coba lagi.');
    throw err;
  }
  const hasil = {
    kuitansi,
    kode: t.kode,
    status: 'ditebus',
    tanggal_tebus: isoWib(waktu),
    metode,
    kode_verifikasi: t.kode_verifikasi,
    ...rincian,
  };
  await catatAudit(tx, pelaku, 'Penebusan', tebus.id, 'simpan', { status: 'gadai_aktif' }, hasil);
  return hasil;
}

/**
 * Catat pembayaran bunga tunai beberapa bulan sekaligus, berurutan dari bulan tertua yang belum
 * dibayar (bayar di muka boleh, BR-03). Nominal klien harus sama dengan hitungan server.
 * Pembayaran + jatuh tempo baru + jejak audit disimpan dalam satu transaksi basis data.
 * @param {{ id: number, ip: string }} pelaku pengurus pencatat
 * @param {string} kode GD-YYMM-NNNN
 * @param {{ jumlah_bulan: number, nominal: number, uang_diterima?: number, tanggal_bayar?: string }} body
 * @throws {AppError} 404, 409 bukan Gadai Aktif / bentrok / nominal beda, 400 tanggal / uang kurang
 */
export async function catatPembayaran(pelaku, kode, body) {
  const t = await transaksiAktif(kode, 'pembayaran bunga tidak bisa dicatat');
  const waktu = waktuSah(body.tanggal_bayar, t, 'tanggal_bayar', 'Tanggal bayar');
  const tagihan =
    bungaBulanan(Number(t.pinjaman_disetujui), Number(t.bunga_persen)) * body.jumlah_bulan;
  const kembalian = cocokkanNominal(tagihan, body);
  const hasil = await prisma.$transaction(async (tx) => {
    await tanpaBuktiMenunggu(tx, t);
    return simpanBayar(tx, t, {
      jumlah_bulan: body.jumlah_bulan,
      waktu,
      metode: 'tunai',
      pelaku,
    });
  });
  perbaruiPrediksi(t.id); // FR-19, tidak ditunggu
  return { ...hasil, uang_diterima: body.uang_diterima ?? null, kembalian };
}

/** Bayar bunga `jumlahBulan` bulan berikutnya (berurutan dari bulan tertua yang belum dibayar). */
export function rincianBunga(t, terbayar, jumlahBulan) {
  const sampai = terbayar + jumlahBulan;
  return {
    jumlah_bulan: jumlahBulan,
    bulan_dari: terbayar + 1,
    bulan_sampai: sampai,
    nominal: bungaBulanan(Number(t.pinjaman_disetujui), Number(t.bunga_persen)) * jumlahBulan,
    jatuh_tempo_baru: jatuhTempo(tanggalWib(t.tanggal_gadai), sampai),
  };
}

/**
 * Inti pencatatan bunga di dalam transaksi basis data `tx` (bayar tunai & terima bukti bunga).
 * @param {{ jumlah_bulan: number, waktu: Date, metode: 'tunai'|'transfer',
 *   pelaku: { id: number, ip: string }, buktiId?: number, bulanDari?: number }} isian
 *   bulanDari = bulan pertama menurut bukti; bila sudah bukan bulan berikutnya yang belum dibayar
 *   (mis. sudah dibayar tunai) → 409.
 */
export async function simpanBayar(
  tx,
  t,
  { jumlah_bulan, waktu, metode, pelaku, buktiId, bulanDari },
) {
  const {
    bulan_dari: dari,
    bulan_sampai: sampai,
    nominal,
    jatuh_tempo_baru: tempo,
  } = rincianBunga(t, await bulanTerbayar(tx, t.id), jumlah_bulan);
  if (bulanDari != null && bulanDari !== dari) throw berubah();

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

  const kuitansi = await nomorKuitansi(tx, waktu);
  let bayar;
  try {
    bayar = await tx.pembayaranBunga.create({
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
        dicatat_oleh: pelaku.id,
      },
      select: { id: true },
    });
  } catch (err) {
    if (err.code === 'P2002') throw AppError.conflict('Nomor kuitansi bentrok, silakan coba lagi.');
    throw err;
  }
  const hasil = {
    kuitansi,
    kode: t.kode,
    tanggal_bayar: isoWib(waktu),
    bulan_dari: dari,
    bulan_sampai: sampai,
    nominal,
    metode,
    jatuh_tempo: iso(tempo),
  };
  await catatAudit(
    tx,
    pelaku,
    'PembayaranBunga',
    bayar.id,
    'simpan',
    { jatuh_tempo: iso(t.jatuh_tempo) },
    hasil,
  );
  return hasil;
}

/**
 * FR-21: kewajiban saat lelang = pokok + bunga bulan tertunggak (jatuh tempo yang sudah lewat)
 * per tanggal lelang; selisih > 0 = kelebihan (keuntungan koperasi), < 0 = kekurangan.
 */
export function rincianLelang(t, terbayar, waktu, hasil) {
  const pokok = Number(t.pinjaman_disetujui);
  const tertunggak = bulanTertunggak(tanggalWib(t.tanggal_gadai), terbayar, tanggalWib(waktu));
  const bunga = tertunggak * bungaBulanan(pokok, Number(t.bunga_persen));
  const terjual = hasil != null;
  return {
    tanggal_lelang: terjual ? isoWib(waktu) : null,
    hasil_lelang: terjual ? hasil : null,
    pokok,
    bulan_tertunggak: tertunggak,
    bunga_tertunggak: bunga,
    kewajiban: pokok + bunga,
    selisih: terjual ? hasil - (pokok + bunga) : null,
  };
}

/**
 * Langkah 1 lelang (FR-21, BR-04): masukkan barang ke lelang. Hanya Gadai Aktif yang sudah
 * melewati batas lelang hari ini (tertunggak ≥ batas_lelang_bulan) dan tidak punya bukti transfer
 * Menunggu (BR-25). Status → 'dilelang'; sejak itu gadai terkunci: tidak bisa dibayar, ditebus,
 * atau dibatalkan. Status, tanggal masuk lelang, dan jejak audit disimpan dalam satu transaksi.
 * @param {{ id: number, ip: string }} pelaku pengurus
 * @throws {AppError} 404; 409 bukan Gadai Aktif / belum melewati batas / bukti menunggu / bentrok
 */
export async function masukLelang(pelaku, kode, sekarang = new Date()) {
  const t = await transaksiAktif(kode, 'tidak bisa dimasukkan ke lelang');
  const { batas_lelang_bulan: batas } = await bacaParameter(['batas_lelang_bulan']);

  return prisma.$transaction(async (tx) => {
    await tanpaBuktiMenunggu(tx, t);
    const rincian = rincianLelang(t, await bulanTerbayar(tx, t.id), sekarang, null);
    if (rincian.bulan_tertunggak < batas) {
      throw AppError.conflict(
        `Belum melewati batas lelang: tertunggak ${rincian.bulan_tertunggak} bulan, minimal ${batas} bulan.`,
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
      data: { status: 'dilelang', tanggal_masuk_lelang: sekarang },
    });
    if (count === 0) throw berubah();
    const { pokok, bulan_tertunggak, bunga_tertunggak, kewajiban } = rincian;
    const hasil = {
      kode: t.kode,
      status: 'dilelang',
      tanggal_masuk_lelang: isoWib(sekarang),
      pokok,
      bulan_tertunggak,
      bunga_tertunggak,
      kewajiban,
    };
    await tx.jejakAudit.create({
      data: {
        entitas: 'TransaksiGadai',
        entitas_id: t.id,
        aksi: 'masuk_lelang',
        nilai_lama: JSON.stringify({ status: 'gadai_aktif' }),
        nilai_baru: JSON.stringify(hasil),
        pelaku_id: pelaku.id,
        ip: pelaku.ip,
      },
    });
    return hasil;
  });
}

/**
 * Langkah 2 lelang (FR-21): tandai barang yang sedang dilelang sudah terjual. Kewajiban (pokok +
 * bunga tertunggak) dihitung per tanggal terjual; selisih > 0 = kelebihan (keuntungan koperasi).
 * Tanggal terjual harus setelah jatuh tempo dan tidak sebelum tanggal masuk lelang.
 * @param {{ id: number, ip: string }} pelaku pengurus
 * @param {{ tanggal_lelang: string, hasil_lelang: number }} body tanggal terjual & hasil penjualan
 * @throws {AppError} 404; 400 tanggal tidak sah; 409 belum dimasukkan ke lelang / sudah terjual / bentrok
 */
export async function lelangTransaksi(pelaku, kode, { tanggal_lelang, hasil_lelang }) {
  const t = await prisma.transaksiGadai.findUnique({
    where: { kode },
    select: { ...PILIH_SIMPAN, tanggal_masuk_lelang: true },
  });
  if (!t) throw AppError.notFound('Transaksi tidak ditemukan.');
  if (t.status === 'gadai_aktif')
    throw AppError.conflict('Barang belum dimasukkan ke lelang. Masukkan ke lelang dulu.');
  if (t.status !== 'dilelang')
    throw AppError.conflict(`Transaksi berstatus ${t.status}, tidak bisa ditandai terjual.`);

  const tanggalMasuk = iso(tanggalWib(t.tanggal_masuk_lelang));
  const salah = (message) =>
    AppError.badRequest('Data yang dikirim belum sesuai.', [{ field: 'tanggal_lelang', message }]);
  if (tanggal_lelang <= iso(t.jatuh_tempo))
    throw salah(`Tanggal terjual harus setelah jatuh tempo ${iso(t.jatuh_tempo)}.`);
  if (tanggal_lelang < tanggalMasuk)
    throw salah(`Tanggal terjual tidak boleh sebelum tanggal masuk lelang ${tanggalMasuk}.`);
  // Terjual di hari yang sama dengan masuk lelang: jangan sampai jamnya lebih awal.
  const waktuIsian = waktuBayar(tanggal_lelang, new Date());
  const waktu = waktuIsian < t.tanggal_masuk_lelang ? t.tanggal_masuk_lelang : waktuIsian;

  return prisma.$transaction(async (tx) => {
    const rincian = rincianLelang(t, await bulanTerbayar(tx, t.id), waktu, hasil_lelang);
    const { count } = await tx.transaksiGadai.updateMany({
      where: { id: t.id, status: 'dilelang' }, // ditandai dua kali bersamaan → hanya satu lolos
      data: { status: 'terjual', tanggal_lelang: waktu, hasil_lelang: BigInt(hasil_lelang) },
    });
    if (count === 0) throw berubah();
    await tx.jejakAudit.create({
      data: {
        entitas: 'TransaksiGadai',
        entitas_id: t.id,
        aksi: 'lelang',
        nilai_lama: JSON.stringify({
          status: 'dilelang',
          tanggal_masuk_lelang: isoWib(t.tanggal_masuk_lelang),
        }),
        nilai_baru: JSON.stringify({ status: 'terjual', ...rincian }),
        pelaku_id: pelaku.id,
        ip: pelaku.ip,
      },
    });
    return { kode: t.kode, status: 'terjual', ...rincian };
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
      select: {
        id: true,
        kode_kuitansi: true,
        bulan_dari: true,
        bulan_sampai: true,
        status: true,
        dicatat_pada: true,
      },
    });
    if (!p) throw AppError.notFound('Pembayaran tidak ditemukan di transaksi ini.');
    if (p.status === 'batal') throw AppError.conflict('Pembayaran ini sudah dibatalkan.');
    if (!hariIni(p.dicatat_pada)) {
      throw AppError.conflict('Pembatalan hanya bisa di hari yang sama dengan pencatatan.');
    }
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

/**
 * Batalkan penebusan yang tidak valid (salah catat). Hanya di hari yang sama, alasan wajib.
 * Baris Penebusan tidak dihapus (status → batal + alasan); transaksi kembali Gadai Aktif dengan
 * rincian tebus dikosongkan (CHECK tebus), jatuh tempo tidak berubah karena tebus tidak
 * menggesernya. Bukti transfer yang dipakai tetap Diterima: dana sudah masuk, catat ulang lewat
 * pembayaran baru bila perlu.
 * @param {{ id: number, ip: string }} pelaku pengurus
 * @throws {AppError} 404; 409 bukan Ditebus / bukan hari yang sama / bentrok
 */
export async function batalkanTebus(pelaku, kode, alasan) {
  const t = await prisma.transaksiGadai.findUnique({
    where: { kode },
    select: {
      id: true,
      status: true,
      tanggal_tebus: true,
      penebusan: {
        where: { status: 'valid' },
        take: 1,
        select: { id: true, kode_kuitansi: true, dicatat_pada: true, pokok: true, bunga: true },
      },
    },
  });
  if (!t) throw AppError.notFound('Transaksi tidak ditemukan.');
  const p = t.penebusan[0];
  if (t.status !== 'ditebus' || !p) {
    throw AppError.conflict(
      `Transaksi berstatus ${t.status}, tidak ada penebusan untuk dibatalkan.`,
    );
  }
  if (!hariIni(p.dicatat_pada)) {
    throw AppError.conflict('Pembatalan hanya bisa di hari yang sama dengan pencatatan.');
  }

  const hasil = await prisma.$transaction(async (tx) => {
    // Syarat status di WHERE: batal ganda bersamaan → hanya satu yang lolos.
    const batal = await tx.penebusan.updateMany({
      where: { id: p.id, status: 'valid' },
      data: { status: 'batal', alasan_batal: alasan },
    });
    const aktif = await tx.transaksiGadai.updateMany({
      where: { id: t.id, status: 'ditebus' },
      data: {
        status: 'gadai_aktif',
        tanggal_tebus: null,
        metode_tebus: null,
        pokok_tebus: null,
        bunga_tebus: null,
      },
    });
    if (batal.count === 0 || aktif.count === 0) throw berubah();
    await catatAudit(
      tx,
      pelaku,
      'Penebusan',
      p.id,
      'batal',
      { status: 'valid', transaksi: 'ditebus', tanggal_tebus: isoWib(t.tanggal_tebus) },
      { status: 'batal', transaksi: 'gadai_aktif', alasan_batal: alasan },
    );
    return { kode, kuitansi: p.kode_kuitansi, status: 'batal', alasan_batal: alasan };
  });
  perbaruiPrediksi(t.id); // FR-19, gadai aktif lagi
  return hasil;
}
