import { prisma } from '../../lib/prisma.js';

export const PER_HALAMAN = 20;

const AKSI = {
  login: 'Masuk ke aplikasi',
  tambah: 'Menambah',
  ubah: 'Mengubah',
  simpan: 'Menyimpan',
  hapus: 'Menghapus',
  ubah_status: 'Mengubah status anggota',
  koreksi: 'Koreksi data transaksi',
  masuk_lelang: 'Memasukkan barang ke lelang',
  lelang: 'Menandai barang lelang terjual',
  batal: 'Membatalkan pembayaran',
  pinjaman_di_atas_maks: 'Pinjaman di atas maksimal',
  akses_berkas: 'Membuka berkas',
  review_terima: 'Menerima pengajuan',
  review_tolak: 'Menolak pengajuan',
  peninjauan_tolak: 'Menolak saat peninjauan',
  terima: 'Menerima bukti transfer',
  tolak: 'Menolak bukti transfer',
};

// Aksi yang artinya bergantung pada entitas (TC-118: tebus dan batal tebus).
const AKSI_ENTITAS = {
  'Penebusan:simpan': 'Menebus barang',
  'Penebusan:batal': 'Membatalkan penebusan',
  'PembayaranBunga:simpan': 'Mencatat pembayaran bunga',
  'TransaksiGadai:tambah': 'Membuat transaksi gadai',
  'TransaksiGadai:tebus': 'Menebus barang (data sintetis)',
};

const ENTITAS = {
  Pengguna: 'Akun',
  Anggota: 'Anggota',
  TransaksiGadai: 'Transaksi',
  PembayaranBunga: 'Pembayaran',
  Penebusan: 'Penebusan',
  PengajuanGadai: 'Pengajuan',
  Berkas: 'Berkas',
  BuktiPembayaran: 'Bukti transfer',
  RekeningKoperasi: 'Rekening tujuan',
  ParameterGadai: 'Parameter gadai',
  JenisBarang: 'Jenis barang',
};

const JENIS_BERKAS = {
  ktp: 'Foto KTP',
  foto_barang: 'Foto barang',
  dokumen_pendukung: 'Dokumen pendukung',
};

/** Kode yang dikenali pengurus (GD-…, PG-…, KW-…, AG-…) untuk entitas yang punya kode. */
async function kodeObjek(baris) {
  const id = (entitas) => baris.filter((b) => b.entitas === entitas).map((b) => b.entitas_id);
  const cari = (model, entitas, kolom) =>
    model.findMany({
      where: { id: { in: id(entitas) } },
      select: { id: true, [kolom]: true },
    });
  const [transaksi, pembayaran, penebusan, pengajuan, anggota] = await Promise.all([
    cari(prisma.transaksiGadai, 'TransaksiGadai', 'kode'),
    cari(prisma.pembayaranBunga, 'PembayaranBunga', 'kode_kuitansi'),
    cari(prisma.penebusan, 'Penebusan', 'kode_kuitansi'),
    cari(prisma.pengajuanGadai, 'PengajuanGadai', 'kode'),
    cari(prisma.anggota, 'Anggota', 'kode_anggota'),
  ]);
  return {
    TransaksiGadai: new Map(transaksi.map((t) => [t.id, t.kode])),
    PembayaranBunga: new Map(pembayaran.map((p) => [p.id, p.kode_kuitansi])),
    Penebusan: new Map(penebusan.map((p) => [p.id, p.kode_kuitansi])),
    PengajuanGadai: new Map(pengajuan.map((p) => [p.id, p.kode])),
    Anggota: new Map(anggota.map((a) => [a.id, a.kode_anggota])),
  };
}

const bacaJson = (teks) => {
  if (teks == null) return null;
  try {
    return JSON.parse(teks);
  } catch {
    return teks;
  }
};

function objek(b, kode, baru) {
  if (b.aksi === 'login') return null;
  if (b.entitas === 'Berkas') {
    const jenis = JENIS_BERKAS[baru?.jenis] ?? 'Berkas';
    return baru?.pengajuan ? `${jenis} ${baru.pengajuan}` : jenis;
  }
  return kode[b.entitas]?.get(b.entitas_id) ?? ENTITAS[b.entitas] ?? b.entitas;
}

/** "2026-12-01" WIB → awal hari itu dalam UTC. */
const awalHariWib = (tgl) => new Date(`${tgl}T00:00:00+07:00`);

/**
 * Jejak audit untuk halaman Jejak Audit pengurus & pemilik (FR-31): semua pengguna,
 * bisa difilter pengguna, aksi, dan rentang tanggal (WIB). IP sengaja tidak dikirim.
 * @param {number} penggunaId pengguna yang sedang masuk (untuk login_terakhir)
 * @param {{ pelaku_id?: number, aksi?: string, dari?: string, sampai?: string, halaman?: number }} filter
 */
export async function daftarJejakAudit(penggunaId, filter = {}) {
  const { pelaku_id, aksi, dari, sampai, halaman = 1 } = filter;
  const waktu = {};
  if (dari) waktu.gte = awalHariWib(dari);
  if (sampai) waktu.lt = new Date(awalHariWib(sampai).getTime() + 24 * 3600_000);
  const where = {
    ...(pelaku_id && { pelaku_id }),
    ...(aksi && { aksi }),
    ...((dari || sampai) && { waktu }),
  };

  const [baris, total, login, pengguna] = await Promise.all([
    prisma.jejakAudit.findMany({
      where,
      orderBy: { waktu: 'desc' },
      skip: (halaman - 1) * PER_HALAMAN,
      take: PER_HALAMAN,
      select: {
        id: true,
        entitas: true,
        entitas_id: true,
        aksi: true,
        nilai_lama: true,
        nilai_baru: true,
        waktu: true,
        pelaku: { select: { id: true, username: true, peran: true } },
      },
    }),
    prisma.jejakAudit.count({ where }),
    prisma.jejakAudit.findFirst({
      where: { pelaku_id: penggunaId, aksi: 'login' },
      orderBy: { waktu: 'desc' },
      skip: 1, // login terbaru = sesi yang sedang dipakai; tampilkan login sebelumnya
      select: { waktu: true },
    }),
    prisma.pengguna.findMany({
      where: { peran: { in: ['pengurus', 'pemilik'] } },
      orderBy: { username: 'asc' },
      select: { id: true, username: true, peran: true },
    }),
  ]);
  const kode = await kodeObjek(baris);

  return {
    login_terakhir: login?.waktu ?? null,
    total,
    halaman,
    per_halaman: PER_HALAMAN,
    pengguna,
    aksi_tersedia: Object.keys(AKSI),
    aktivitas: baris.map((b) => {
      const lama = bacaJson(b.nilai_lama);
      const baru = bacaJson(b.nilai_baru);
      return {
        id: String(b.id),
        waktu: b.waktu,
        kode_aksi: b.aksi,
        aksi: AKSI_ENTITAS[`${b.entitas}:${b.aksi}`] ?? AKSI[b.aksi] ?? b.aksi.replaceAll('_', ' '),
        objek: objek(b, kode, baru),
        pelaku: b.pelaku ?? null,
        nilai_lama: lama,
        nilai_baru: baru,
      };
    }),
  };
}
