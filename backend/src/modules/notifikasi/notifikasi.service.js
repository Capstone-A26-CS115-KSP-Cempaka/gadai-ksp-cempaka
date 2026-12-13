import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { bacaParameter } from '../katalog/katalog.service.js';
import { tandaiKedaluwarsa } from '../pengajuan/pengajuan.kedaluwarsa.js';
import { tanggalWib } from '../pengajuan/pengajuan.peninjauan.js';

/**
 * Notifikasi dalam aplikasi: membuat, daftar, dan tanda dibaca (FR-38).
 * Modul: notifikasi · Penanggung jawab: Hafizh
 *
 * Cara memakai dari modul lain, cukup satu baris setelah perubahan status tersimpan:
 *   await kirimNotifikasi('pengajuan_diterima', kodePengajuan);
 */

const HARI = 86_400_000;
const rupiah = (n) => `Rp ${Number(n).toLocaleString('id-ID')}`;
const tanggal = (d) =>
  new Intl.DateTimeFormat('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Jakarta',
  }).format(d);
const bulan = (b) =>
  b.bulan_dari === b.bulan_sampai ? `${b.bulan_dari}` : `${b.bulan_dari}–${b.bulan_sampai}`;

const ANGGOTA = { select: { pengguna_id: true } };
const TRANSAKSI = { select: { kode: true, nama_barang_snap: true, anggota: ANGGOTA } };

/** Cara membaca data kejadian dari kuncinya (id anggota, kode PG/GD, kode kuitansi, atau id sesi pesan). */
const MUAT = {
  anggota: (id) =>
    prisma.anggota.findUnique({
      where: { id },
      select: { pengguna_id: true, kode_anggota: true, alasan_tolak: true },
    }),
  pengajuan: (kode) =>
    prisma.pengajuanGadai.findUnique({
      where: { kode },
      select: {
        kode: true,
        nama_barang_snap: true,
        alasan_tolak: true,
        batas_kedatangan: true,
        anggota: ANGGOTA,
      },
    }),
  transaksi: (kode) =>
    prisma.transaksiGadai.findUnique({
      where: { kode },
      select: {
        kode: true,
        nama_barang_snap: true,
        pinjaman_disetujui: true,
        bunga_per_bulan: true,
        jatuh_tempo: true,
        anggota: ANGGOTA,
      },
    }),
  pembayaran: (kode_kuitansi) =>
    prisma.pembayaranBunga.findUnique({
      where: { kode_kuitansi },
      select: {
        kode_kuitansi: true,
        bulan_dari: true,
        bulan_sampai: true,
        nominal: true,
        transaksi: TRANSAKSI,
      },
    }),
  eskalasi: (id) =>
    prisma.eskalasi.findUnique({ where: { id }, select: { ringkasan: true, anggota: ANGGOTA } }),
};

const alasan = (d) => (d.alasan_tolak ? ` Alasan: ${d.alasan_tolak}` : '');
const keGadai = (t) => `/anggota/gadai/${t.kode}`;
const kePengajuan = (p) => `/anggota/pengajuan/${p.kode}`;

/** Jenis kejadian → [sumber data, isi]. Isi: [judul, pesan, tautan]. */
const JENIS = {
  pendaftaran_diterima: [
    'anggota',
    (a) => [
      'Pendaftaran diterima',
      `Akun Anda sudah aktif dengan kode anggota ${a.kode_anggota}. Anda bisa mulai mengajukan gadai.`,
      '/anggota/ajukan',
    ],
  ],
  pendaftaran_ditolak: [
    'anggota',
    (a) => [
      'Pendaftaran ditolak',
      `Pendaftaran Anda belum dapat diterima.${alasan(a)}`,
      '/anggota',
    ],
  ],
  pengajuan_diterima: [
    'pengajuan',
    (p) => [
      'Pengajuan diterima',
      `Silakan datang ke koperasi paling lambat ${tanggal(p.batas_kedatangan)} dengan membawa barang dan dokumen. Sebutkan nomor ${p.kode}.`,
      kePengajuan(p),
    ],
  ],
  pengajuan_ditolak: [
    'pengajuan',
    (p) => [
      'Pengajuan ditolak',
      `${p.kode}, ${p.nama_barang_snap} ditolak.${alasan(p)}`,
      kePengajuan(p),
    ],
  ],
  pengajuan_kedaluwarsa: [
    'pengajuan',
    (p) => [
      'Pengajuan kedaluwarsa',
      `${p.kode} kedaluwarsa, silakan ajukan ulang.`,
      kePengajuan(p),
    ],
  ],
  gadai_aktif: [
    'transaksi',
    (t) => [
      'Transaksi Gadai Aktif',
      `${t.kode} aktif: pinjaman ${rupiah(t.pinjaman_disetujui)}, bunga ${rupiah(t.bunga_per_bulan)}/bulan, jatuh tempo ${tanggal(t.jatuh_tempo)}.`,
      keGadai(t),
    ],
  ],
  pembayaran_tercatat: [
    'pembayaran',
    (b) => [
      'Pembayaran tercatat',
      `Bunga bulan ${bulan(b)} ${b.transaksi.kode} sebesar ${rupiah(b.nominal)} sudah tercatat, kuitansi ${b.kode_kuitansi}.`,
      keGadai(b.transaksi),
    ],
  ],
  gadai_ditebus: [
    'transaksi',
    (t) => ['Barang ditebus', `${t.kode}, ${t.nama_barang_snap} sudah ditebus.`, keGadai(t)],
  ],
  // Pengurus membatalkan penebusan yang salah catat (hari yang sama): gadai aktif kembali.
  tebus_dibatalkan: [
    'transaksi',
    (t) => [
      'Penebusan dibatalkan',
      `Penebusan ${t.kode}, ${t.nama_barang_snap} dibatalkan pengurus. Gadai aktif kembali, jatuh tempo ${tanggal(t.jatuh_tempo)}.`,
      keGadai(t),
    ],
  ],
  jatuh_tempo: [
    'transaksi',
    (t, ambang) => [
      `Jatuh tempo dalam ${ambang} hari`,
      `${t.kode} jatuh tempo ${tanggal(t.jatuh_tempo)}. Bayar bunga ${rupiah(t.bunga_per_bulan)} di kantor atau via transfer.`,
      keGadai(t),
    ],
  ],
  pesan_pengurus: [
    'eskalasi',
    (e) => [
      'Pengurus membalas pesan Anda',
      `Pertanyaan Anda "${e.ringkasan}" sudah dibalas. Buka Asisten untuk melanjutkan obrolan.`,
      '/anggota/asisten',
    ],
  ],
};

/** Baris siap simpan; pesan dipotong sesuai panjang kolom. */
function barisBaru(penggunaId, jenis, data, ambang) {
  const [judul, pesan, tautan] = JENIS[jenis][1](data, ambang);
  return { pengguna_id: penggunaId, jenis, judul, pesan: pesan.slice(0, 300), tautan };
}

/**
 * Membuat satu notifikasi untuk anggota pemilik data. Dipanggil SETELAH perubahan tersimpan.
 * Tidak pernah melempar galat: kegagalan notifikasi tidak boleh membatalkan aksi pengurus.
 * Anggota tanpa akun dilewati.
 * @param {keyof JENIS} jenis
 * @param {number|string} kunci id anggota, kode PG/GD, atau kode kuitansi sesuai jenisnya
 */
export async function kirimNotifikasi(jenis, kunci) {
  try {
    const data = await MUAT[JENIS[jenis][0]](kunci);
    const anggota = data?.anggota ?? data?.transaksi?.anggota ?? data;
    if (!anggota?.pengguna_id) return;
    await prisma.notifikasi.create({ data: barisBaru(anggota.pengguna_id, jenis, data) });
  } catch (err) {
    console.error(`Notifikasi ${jenis} gagal dibuat:`, err.message);
  }
}

/**
 * Pengingat jatuh tempo (≤ ambang hari), satu kali per jatuh tempo.
 * shortcut: dibuat saat anggota membuka aplikasi; ganti jadwal harian bila kelak ada notifikasi di luar aplikasi.
 */
async function buatPengingat(penggunaId) {
  const { ambang_jatuh_tempo_hari: ambang } = await bacaParameter(['ambang_jatuh_tempo_hari']);
  const hari = tanggalWib(new Date());
  const gadai = await prisma.transaksiGadai.findMany({
    where: {
      anggota: { pengguna_id: penggunaId },
      status: 'gadai_aktif',
      jatuh_tempo: { gte: hari, lte: new Date(hari.getTime() + ambang * HARI) },
    },
    select: { kode: true, bunga_per_bulan: true, jatuh_tempo: true },
  });
  if (!gadai.length) return;

  // Pesan memuat kode & tanggal jatuh tempo, jadi cukup untuk mengenali pengingat yang sudah ada.
  const baris = gadai.map((t) => barisBaru(penggunaId, 'jatuh_tempo', t, ambang));
  const yangBelum = async (db) => {
    const ada = await db.notifikasi.findMany({
      where: {
        pengguna_id: penggunaId,
        jenis: 'jatuh_tempo',
        pesan: { in: baris.map((b) => b.pesan) },
      },
      select: { pesan: true },
    });
    const pesan = new Set(ada.map((a) => a.pesan));
    return baris.filter((b) => !pesan.has(b.pesan));
  };
  if (!(await yangBelum(prisma)).length) return;

  // Baris akun dikunci: dua permintaan bersamaan tidak membuat pengingat ganda.
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM Pengguna WITH (UPDLOCK, ROWLOCK) WHERE id = ${penggunaId}`;
    const data = await yangBelum(tx);
    if (data.length) await tx.notifikasi.createMany({ data });
  });
}

/**
 * Disiapkan sebelum notifikasi anggota dibaca (daftar maupun jumlah lonceng): pengingat jatuh
 * tempo dibuat dan pengajuan yang lewat batas kedatangan ditandai (BR-13), supaya kabarnya
 * muncul tanpa anggota harus membuka halaman lain dulu. Gagal tidak menutup daftar; dicoba lagi
 * pada pembukaan berikutnya.
 */
async function siapkan(user) {
  if (user.peran !== 'anggota') return;
  await buatPengingat(user.id).catch((err) =>
    console.error('Pengingat jatuh tempo gagal dibuat:', err.message),
  );
  await tandaiKedaluwarsa({ anggota: { pengguna_id: user.id } }).catch((err) =>
    console.error('Penanda kedaluwarsa gagal:', err.message),
  );
}

// Tab di halaman Notifikasi (A05): pengajuan_* dan pendaftaran_*; sisanya (termasuk jenis lama
// yang tidak dikenal) masuk Gadai.
const AWALAN_TAB = ['pengajuan', 'pendaftaran'];
const jenisTab = (tab) => Object.keys(JENIS).filter((j) => j.startsWith(`${tab}_`));
function saringTab(tab) {
  if (AWALAN_TAB.includes(tab)) return { jenis: { in: jenisTab(tab) } };
  if (tab === 'gadai') return { jenis: { notIn: AWALAN_TAB.flatMap(jenisTab) } };
  return {};
}

/**
 * Notifikasi milik akun yang masuk, terbaru dulu, per halaman (20, sama dengan Pemantauan),
 * beserta jumlah belum dibaca.
 * @param {{ id: number, peran: string }} user isi token
 * @param {{ tab?: string, page?: number, limit?: number }} [q]
 * @returns {Promise<{ data: object[], belum_dibaca: number, meta: object }>}
 */
export async function daftarNotifikasi(user, { tab = 'semua', page = 1, limit = 20 } = {}) {
  await siapkan(user);
  const where = { pengguna_id: user.id, ...saringTab(tab) };
  const [data, total, belum_dibaca] = await Promise.all([
    prisma.notifikasi.findMany({
      where,
      orderBy: [{ dibuat_pada: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        jenis: true,
        judul: true,
        pesan: true,
        tautan: true,
        dibaca: true,
        dibuat_pada: true,
      },
    }),
    prisma.notifikasi.count({ where }),
    prisma.notifikasi.count({ where: { pengguna_id: user.id, dibaca: false } }),
  ]);
  return {
    data,
    belum_dibaca,
    meta: { page, limit, total, total_halaman: Math.max(1, Math.ceil(total / limit)) },
  };
}

/**
 * Hanya jumlah belum dibaca, untuk lencana lonceng yang dimuat ulang tiap menit.
 * @param {{ id: number, peran: string }} user
 */
export async function jumlahBelumDibaca(user) {
  await siapkan(user);
  return {
    belum_dibaca: await prisma.notifikasi.count({ where: { pengguna_id: user.id, dibaca: false } }),
  };
}

/**
 * Menandai satu notifikasi milik sendiri sudah dibaca (aman diulang).
 * @throws {AppError} 404 tidak ada atau milik orang lain
 */
export async function tandaiDibaca(penggunaId, id) {
  const { count } = await prisma.notifikasi.updateMany({
    where: { id, pengguna_id: penggunaId },
    data: { dibaca: true },
  });
  if (!count) throw AppError.notFound('Notifikasi tidak ditemukan.');
  return { id, dibaca: true };
}

/** Menandai semua notifikasi milik sendiri sudah dibaca. */
export async function tandaiSemuaDibaca(penggunaId) {
  const { count } = await prisma.notifikasi.updateMany({
    where: { pengguna_id: penggunaId, dibaca: false },
    data: { dibaca: true },
  });
  return { ditandai: count };
}
