import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { tulisAudit } from '../jejak-audit/jejak-audit.catat.js';

// Logika verifikasi pendaftaran anggota (FR-42). Penanggung jawab: Daniel.
// Nama kolom mengikuti ERD v2.3 / modul pendaftaran; model Anggota disiapkan Atfal.

const kolomDaftar = {
  id: true,
  kode_pendaftaran: true,
  nama_sesuai_ktp: true,
  nik_tersamar: true,
  status_akun: true,
  dibuat_pada: true,
};
// nik_hmac sengaja tidak pernah dipilih.
const kolomDetail = {
  ...kolomDaftar,
  kode_anggota: true,
  alamat: true,
  nomor_telepon: true,
  ktp_berkas_id: true,
  alasan_tolak: true,
  diverifikasi_oleh: true,
  diverifikasi_pada: true,
};

const AKTIF = 'gadai_aktif';

/** Daftar per status, dengan jumlah gadai aktif (kolom AKTIF di Figma 11). */
export async function daftarAnggota({ status_akun }) {
  const baris = await prisma.anggota.findMany({
    where: { status_akun },
    select: {
      ...kolomDaftar,
      kode_anggota: true,
      _count: { select: { transaksi: { where: { status: AKTIF } } } },
    },
    orderBy: { dibuat_pada: 'asc' },
  });
  return baris.map(({ _count, ...a }) => ({ ...a, gadai_aktif: _count?.transaksi ?? 0 }));
}

export async function detailAnggota(id) {
  const anggota = await prisma.anggota.findUnique({
    where: { id },
    select: { ...kolomDetail, pengguna: { select: { username: true } } },
  });
  if (!anggota) throw AppError.notFound('Anggota tidak ditemukan.');
  // Nama pengguna ditampilkan di nota "Pendaftaran diterima" (Figma S-06).
  const { pengguna, ...data } = anggota;
  return { ...data, username: pengguna?.username ?? null };
}

const iso = (d) => d?.toISOString() ?? null;
const tanggal = (d) => d?.toISOString().slice(0, 10) ?? null;

/**
 * Profil anggota untuk pengurus (Figma 23): data pribadi minimal, akun login, statistik,
 * dan riwayat gadai, pengajuan, serta pembayaran. NIK hanya tersamar; KTP lewat GET /berkas/:id.
 * @throws {AppError} 404 bila tidak ada
 */
export async function profilAnggota(id) {
  const a = await prisma.anggota.findUnique({
    where: { id },
    select: {
      ...kolomDetail,
      pengguna: { select: { username: true } },
      verifikator: { select: { username: true } },
      transaksi: {
        orderBy: { tanggal_gadai: 'desc' },
        select: {
          kode: true,
          nama_barang_snap: true,
          pinjaman_disetujui: true,
          tanggal_gadai: true,
          jatuh_tempo: true,
          tanggal_tebus: true,
          tanggal_lelang: true,
          status: true,
          pembayaran_bunga: {
            orderBy: { tanggal_bayar: 'desc' },
            select: {
              kode_kuitansi: true,
              tanggal_bayar: true,
              bulan_dari: true,
              bulan_sampai: true,
              nominal: true,
              metode: true,
              status: true,
            },
          },
        },
      },
      pengajuan: {
        orderBy: { diajukan_pada: 'desc' },
        select: {
          kode: true,
          nama_barang_snap: true,
          pinjaman_diminta: true,
          status: true,
          diajukan_pada: true,
        },
      },
    },
  });
  if (!a) throw AppError.notFound('Anggota tidak ditemukan.');
  const { pengguna, verifikator, transaksi, pengajuan, ...data } = a;
  const aktif = transaksi.filter((t) => t.status === AKTIF);
  return {
    ...data,
    username: pengguna?.username ?? null,
    diverifikasi_oleh_nama: verifikator?.username ?? null,
    statistik: {
      gadai_aktif: aktif.length,
      total_gadai: transaksi.length,
      ditebus: transaksi.filter((t) => t.status === 'ditebus').length,
      pokok_aktif: aktif.reduce((s, t) => s + Number(t.pinjaman_disetujui), 0),
    },
    gadai: transaksi.map((t) => ({
      kode: t.kode,
      nama_barang: t.nama_barang_snap,
      pinjaman: Number(t.pinjaman_disetujui),
      tanggal_gadai: iso(t.tanggal_gadai),
      jatuh_tempo: tanggal(t.jatuh_tempo),
      tanggal_selesai: iso(t.tanggal_tebus ?? t.tanggal_lelang),
      status: t.status,
    })),
    pengajuan: pengajuan.map((p) => ({
      kode: p.kode,
      nama_barang: p.nama_barang_snap,
      pinjaman_diminta: Number(p.pinjaman_diminta),
      status: p.status,
      diajukan_pada: iso(p.diajukan_pada),
    })),
    pembayaran: transaksi
      .flatMap((t) =>
        t.pembayaran_bunga.map((b) => ({
          kode_kuitansi: b.kode_kuitansi,
          kode_gadai: t.kode,
          tanggal_bayar: iso(b.tanggal_bayar),
          bulan_dari: b.bulan_dari,
          bulan_sampai: b.bulan_sampai,
          nominal: Number(b.nominal),
          metode: b.metode,
          status: b.status,
        })),
      )
      .sort((x, y) => y.tanggal_bayar.localeCompare(x.tanggal_bayar)),
  };
}

// AG-YYMM-NNNN, nomor urut per bulan (WIB), mengikuti pola DF-YYMM-NNNN.
export function kodeAnggotaBerikutnya(kodeTerakhir, waktu = new Date()) {
  const wib = new Date(waktu.getTime() + 7 * 3600 * 1000);
  const awalan = `AG-${String(wib.getUTCFullYear()).slice(2)}${String(wib.getUTCMonth() + 1).padStart(2, '0')}-`;
  const urut = kodeTerakhir?.startsWith(awalan) ? Number(kodeTerakhir.slice(awalan.length)) + 1 : 1;
  return awalan + String(urut).padStart(4, '0');
}

export function verifikasiAnggota(id, { aksi, alasan }, penggunaId) {
  return prisma
    .$transaction(async (tx) => {
      const anggota = await tx.anggota.findUnique({ where: { id }, select: { status_akun: true } });
      if (!anggota) throw AppError.notFound('Anggota tidak ditemukan.');
      if (anggota.status_akun !== 'menunggu')
        throw AppError.conflict('Pendaftaran ini sudah diverifikasi.');

      const jejak = { diverifikasi_oleh: penggunaId, diverifikasi_pada: new Date() };
      let data;
      if (aksi === 'terima') {
        const kodeBaru = kodeAnggotaBerikutnya(null);
        const terakhir = await tx.anggota.findFirst({
          where: { kode_anggota: { startsWith: kodeBaru.slice(0, 8) } },
          orderBy: { kode_anggota: 'desc' },
          select: { kode_anggota: true },
        });
        // shortcut: dua penerimaan bersamaan bisa dapat nomor sama; kolom unik menolaknya (P2002 → 409, pengurus coba lagi), tambah retry bila sering terjadi.
        data = {
          ...jejak,
          status_akun: 'aktif',
          kode_anggota: kodeAnggotaBerikutnya(terakhir?.kode_anggota),
        };
      } else {
        data = { ...jejak, status_akun: 'ditolak', alasan_tolak: alasan };
      }
      return tx.anggota.update({ where: { id }, data, select: kolomDetail });
    })
    .catch((err) => {
      if (err.code === 'P2002') throw AppError.conflict('Kode anggota sedang dipakai. Coba lagi.');
      throw err;
    });
}

/**
 * Mengubah status akun anggota Aktif ↔ Nonaktif (BR-14) dan mencatatnya di jejak audit.
 * Anggota nonaktif tidak bisa membuka fitur gadai (requireActiveMember) sampai diaktifkan lagi.
 * @throws {AppError} 404 tidak ada, 409 status awal bukan aktif/nonaktif atau sudah sama
 */
export function ubahStatusAnggota(id, { status_akun, alasan }, pelaku) {
  return prisma.$transaction(async (tx) => {
    const anggota = await tx.anggota.findUnique({ where: { id }, select: { status_akun: true } });
    if (!anggota) throw AppError.notFound('Anggota tidak ditemukan.');
    if (!['aktif', 'nonaktif'].includes(anggota.status_akun)) {
      throw AppError.conflict('Hanya anggota Aktif atau Nonaktif yang statusnya bisa diubah.');
    }
    if (anggota.status_akun === status_akun) {
      throw AppError.conflict(`Anggota sudah berstatus ${status_akun}.`);
    }
    const hasil = await tx.anggota.update({
      where: { id },
      data: { status_akun },
      select: kolomDetail,
    });
    await tulisAudit(
      {
        pelakuId: pelaku.id,
        ip: pelaku.ip,
        entitas: 'Anggota',
        entitasId: id,
        aksi: 'ubah_status',
        lama: { status_akun: anggota.status_akun },
        baru: { status_akun, alasan },
      },
      tx,
    );
    return hasil;
  });
}
