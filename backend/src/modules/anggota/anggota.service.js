import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';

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

export function daftarAnggota({ status_akun, kode }) {
  return prisma.anggota.findMany({
    where: kode ? { kode_anggota: kode } : { status_akun },
    select: { ...kolomDaftar, kode_anggota: true },
    orderBy: { dibuat_pada: 'asc' },
  });
}

export async function detailAnggota(id) {
  const anggota = await prisma.anggota.findUnique({ where: { id }, select: kolomDetail });
  if (!anggota) throw AppError.notFound('Anggota tidak ditemukan.');
  return anggota;
}

// AG-YYMM-NNNN, nomor urut per bulan (WIB), mengikuti pola DF-YYMM-NNNN.
export function kodeAnggotaBerikutnya(kodeTerakhir, waktu = new Date()) {
  const wib = new Date(waktu.getTime() + 7 * 3600 * 1000);
  const awalan = `AG-${String(wib.getUTCFullYear()).slice(2)}${String(wib.getUTCMonth() + 1).padStart(2, '0')}-`;
  const urut = kodeTerakhir?.startsWith(awalan) ? Number(kodeTerakhir.slice(awalan.length)) + 1 : 1;
  return awalan + String(urut).padStart(4, '0');
}

export function verifikasiAnggota(id, { aksi, alasan }, penggunaId) {
  return prisma.$transaction(async (tx) => {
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
  }).catch((err) => {
    if (err.code === 'P2002') throw AppError.conflict('Kode anggota sedang dipakai. Coba lagi.');
    throw err;
  });
}
