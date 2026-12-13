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

/**
 * Daftar per status, dengan jumlah gadai aktif (kolom AKTIF di Figma 11). Urut dari pendaftaran
 * terlama (atau `urut: 'terbaru'`). `cari` = nama, kode anggota, atau kode pendaftaran
 * (% _ [ dicari apa adanya).
 * Dengan `page`: per halaman → { data, meta: { page, limit, total, total_halaman } }, sama dengan
 * GET /pemantauan/lelang. Tanpa `page`: semua baris (array) untuk pemakai yang belum pindah.
 */
export async function daftarAnggota({ status_akun, cari, urut = 'terlama', page, limit = 20 }) {
  const kata = cari?.trim().replace(/[%_[]/g, '[$&]');
  const where = {
    status_akun,
    ...(kata && {
      OR: [
        { nama_sesuai_ktp: { contains: kata } },
        { kode_anggota: { contains: kata } },
        { kode_pendaftaran: { contains: kata } },
      ],
    }),
  };
  const arah = urut === 'terbaru' ? 'desc' : 'asc';
  const ambil = (halaman) =>
    prisma.anggota.findMany({
      where,
      select: {
        ...kolomDaftar,
        kode_anggota: true,
        _count: { select: { transaksi: { where: { status: AKTIF } } } },
      },
      orderBy: [{ dibuat_pada: arah }, { id: arah }],
      ...(halaman && { skip: (halaman - 1) * limit, take: limit }),
    });
  const rapikan = (baris) =>
    baris.map(({ _count, ...a }) => ({ ...a, gadai_aktif: _count?.transaksi ?? 0 }));

  if (!page) return rapikan(await ambil());
  const [total, baris] = await Promise.all([prisma.anggota.count({ where }), ambil(page)]);
  return {
    data: rapikan(baris),
    meta: { page, limit, total, total_halaman: Math.max(1, Math.ceil(total / limit)) },
  };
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

const PILIH_GADAI = {
  kode: true,
  nama_barang_snap: true,
  pinjaman_disetujui: true,
  tanggal_gadai: true,
  jatuh_tempo: true,
  tanggal_tebus: true,
  tanggal_lelang: true,
  status: true,
};
const keGadai = (t) => ({
  kode: t.kode,
  nama_barang: t.nama_barang_snap,
  pinjaman: Number(t.pinjaman_disetujui),
  tanggal_gadai: iso(t.tanggal_gadai),
  jatuh_tempo: tanggal(t.jatuh_tempo),
  tanggal_selesai: iso(t.tanggal_tebus ?? t.tanggal_lelang),
  status: t.status,
});

/**
 * Profil anggota untuk pengurus (Figma 23): data pribadi minimal, akun login, statistik, dan
 * barang yang masih digadai. Riwayat lengkap per halaman lewat riwayatAnggota.
 * `semuaGadai`: panel profil Pemilik (Figma P08) tetap mendapat semua gadai seperti sebelumnya.
 * NIK hanya tersamar; KTP lewat GET /berkas/:id.
 * @param {number} id
 * @param {{ semuaGadai?: boolean }} [opsi]
 * @throws {AppError} 404 bila tidak ada
 */
export async function profilAnggota(id, { semuaGadai = false } = {}) {
  const [a, perStatus, gadai] = await Promise.all([
    prisma.anggota.findUnique({
      where: { id },
      select: {
        ...kolomDetail,
        pengguna: { select: { username: true } },
        verifikator: { select: { username: true } },
      },
    }),
    prisma.transaksiGadai.groupBy({
      by: ['status'],
      where: { anggota_id: id },
      _count: { _all: true },
      _sum: { pinjaman_disetujui: true },
    }),
    prisma.transaksiGadai.findMany({
      where: { anggota_id: id, ...(!semuaGadai && { status: AKTIF }) },
      orderBy: [{ tanggal_gadai: 'desc' }, { id: 'desc' }],
      select: PILIH_GADAI,
    }),
  ]);
  if (!a) throw AppError.notFound('Anggota tidak ditemukan.');
  const { pengguna, verifikator, ...data } = a;
  const per = (s) => perStatus.find((g) => g.status === s);
  return {
    ...data,
    username: pengguna?.username ?? null,
    diverifikasi_oleh_nama: verifikator?.username ?? null,
    statistik: {
      gadai_aktif: per(AKTIF)?._count._all ?? 0,
      total_gadai: perStatus.reduce((n, g) => n + g._count._all, 0),
      ditebus: per('ditebus')?._count._all ?? 0,
      pokok_aktif: Number(per(AKTIF)?._sum.pinjaman_disetujui ?? 0),
    },
    ...(semuaGadai ? { gadai: gadai.map(keGadai) } : { barang_aktif: gadai.map(keGadai) }),
  };
}

// Riwayat di profil: [model, where per anggota, urutan, select, bentuk JSON].
const RIWAYAT = {
  gadai: {
    model: 'transaksiGadai',
    where: (id) => ({ anggota_id: id }),
    orderBy: [{ tanggal_gadai: 'desc' }, { id: 'desc' }],
    select: PILIH_GADAI,
    keJson: keGadai,
  },
  pengajuan: {
    model: 'pengajuanGadai',
    where: (id) => ({ anggota_id: id }),
    orderBy: [{ diajukan_pada: 'desc' }, { id: 'desc' }],
    select: {
      kode: true,
      nama_barang_snap: true,
      pinjaman_diminta: true,
      status: true,
      diajukan_pada: true,
    },
    keJson: (p) => ({
      kode: p.kode,
      nama_barang: p.nama_barang_snap,
      pinjaman_diminta: Number(p.pinjaman_diminta),
      status: p.status,
      diajukan_pada: iso(p.diajukan_pada),
    }),
  },
  pembayaran: {
    model: 'pembayaranBunga',
    where: (id) => ({ transaksi: { anggota_id: id } }),
    orderBy: [{ tanggal_bayar: 'desc' }, { id: 'desc' }],
    select: {
      kode_kuitansi: true,
      tanggal_bayar: true,
      bulan_dari: true,
      bulan_sampai: true,
      nominal: true,
      metode: true,
      status: true,
      transaksi: { select: { kode: true } },
    },
    keJson: (b) => ({
      kode_kuitansi: b.kode_kuitansi,
      kode_gadai: b.transaksi.kode,
      tanggal_bayar: iso(b.tanggal_bayar),
      bulan_dari: b.bulan_dari,
      bulan_sampai: b.bulan_sampai,
      nominal: Number(b.nominal),
      metode: b.metode,
      status: b.status,
    }),
  },
};

/**
 * Riwayat gadai, pengajuan, atau pembayaran bunga satu anggota, terbaru dulu, per halaman
 * (20, sama dengan Pemantauan).
 * @param {number} id
 * @param {{ jenis: 'gadai'|'pengajuan'|'pembayaran', page: number, limit: number }} q
 * @throws {AppError} 404 bila anggota tidak ada
 */
export async function riwayatAnggota(id, { jenis, page, limit }) {
  const r = RIWAYAT[jenis];
  const where = r.where(id);
  const [ada, baris, total] = await Promise.all([
    prisma.anggota.findUnique({ where: { id }, select: { id: true } }),
    prisma[r.model].findMany({
      where,
      orderBy: r.orderBy,
      select: r.select,
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma[r.model].count({ where }),
  ]);
  if (!ada) throw AppError.notFound('Anggota tidak ditemukan.');
  return {
    data: baris.map(r.keJson),
    meta: { page, limit, total, total_halaman: Math.max(1, Math.ceil(total / limit)) },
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
