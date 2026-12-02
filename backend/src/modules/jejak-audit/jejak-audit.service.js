import { prisma } from '../../lib/prisma.js';

const BATAS = 20;

const AKSI = {
  login: 'Masuk ke aplikasi',
  tambah: 'Menambah',
  ubah: 'Mengubah',
  hapus: 'Menghapus',
  koreksi: 'Koreksi data transaksi',
  lelang: 'Menandai siap lelang',
  batal: 'Membatalkan pembayaran',
  pinjaman_di_atas_maks: 'Pinjaman di atas maksimal',
};

const ENTITAS = {
  Pengguna: 'Akun',
  TransaksiGadai: 'Transaksi',
  PembayaranBunga: 'Pembayaran',
  RekeningKoperasi: 'Rekening tujuan',
  ParameterGadai: 'Parameter gadai',
  JenisBarang: 'Jenis barang',
};

/** Kode yang dikenali pengurus (GD-…, KW-…) untuk entitas yang punya kode; lainnya nama entitas. */
async function kodeObjek(baris) {
  const id = (entitas) => baris.filter((b) => b.entitas === entitas).map((b) => b.entitas_id);
  const [transaksi, pembayaran] = await Promise.all([
    prisma.transaksiGadai.findMany({
      where: { id: { in: id('TransaksiGadai') } },
      select: { id: true, kode: true },
    }),
    prisma.pembayaranBunga.findMany({
      where: { id: { in: id('PembayaranBunga') } },
      select: { id: true, kode_kuitansi: true },
    }),
  ]);
  return {
    TransaksiGadai: new Map(transaksi.map((t) => [t.id, t.kode])),
    PembayaranBunga: new Map(pembayaran.map((p) => [p.id, p.kode_kuitansi])),
  };
}

/**
 * Login sebelum sesi ini (null bila baru sekali login) + 20 jejak audit terbaru milik pengguna yang sedang masuk (halaman Akun pengurus).
 * nilai_lama/nilai_baru dan IP sengaja tidak dikirim.
 * @param {number} penggunaId
 */
export async function aktivitasSaya(penggunaId) {
  const [baris, login] = await Promise.all([
    prisma.jejakAudit.findMany({
      where: { pelaku_id: penggunaId },
      orderBy: { waktu: 'desc' },
      take: BATAS,
      select: { id: true, entitas: true, entitas_id: true, aksi: true, waktu: true },
    }),
    prisma.jejakAudit.findFirst({
      where: { pelaku_id: penggunaId, aksi: 'login' },
      orderBy: { waktu: 'desc' },
      skip: 1, // login terbaru = sesi yang sedang dipakai; tampilkan login sebelumnya
      select: { waktu: true },
    }),
  ]);
  const kode = await kodeObjek(baris);

  return {
    login_terakhir: login?.waktu ?? null,
    aktivitas: baris.map((b) => ({
      id: String(b.id),
      waktu: b.waktu,
      aksi: AKSI[b.aksi] ?? b.aksi.replaceAll('_', ' '),
      objek:
        b.aksi === 'login'
          ? null
          : (kode[b.entitas]?.get(b.entitas_id) ?? ENTITAS[b.entitas] ?? b.entitas),
    })),
  };
}
