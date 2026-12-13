import Joi from 'joi';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { pinjamanDisarankan } from '../../utils/hitung.js';
import { bacaParameter } from '../katalog/katalog.service.js';
import { kirimNotifikasi } from '../notifikasi/notifikasi.service.js';
import { tulisAudit } from '../jejak-audit/jejak-audit.catat.js';
import { ambilBerkasPrivat } from '../berkas/berkas.service.js';
import { ENTITAS_BARANG, PILIH, keJson } from './pengajuan.service.js';
import { tandaiKedaluwarsa } from './pengajuan.kedaluwarsa.js';

/**
 * Pengajuan sisi pengurus: daftar, detail, review terima/tolak (FR-35, BR-11, BR-13).
 * Penanggung jawab: Daniel.
 */

const STATUS = ['diajukan', 'diterima', 'ditolak', 'dibatalkan', 'kedaluwarsa', 'selesai'];
const PILIH_PENGURUS = {
  ...PILIH,
  anggota: { select: { kode_anggota: true, nama_sesuai_ktp: true } },
};
const keJsonPengurus = (p) => ({ ...keJson(p), anggota: p.anggota });

// akan_kedaluwarsa bukan status tersimpan: Diterima yang batas kedatangannya ≤ 1 hari lagi (FR-20).
// ditolak_dibatalkan = tab "Ditolak / Dibatalkan" di Pengajuan Masuk.
// Tanpa `page` → semua baris (anggota & pemanggil lama); dengan `page` → per halaman + meta.
export const daftarQuery = Joi.object({
  status: Joi.string().valid(...STATUS, 'akan_kedaluwarsa', 'ditolak_dibatalkan'),
  cari: Joi.string().trim().max(100).allow(''),
  jenis_barang_id: Joi.number().integer().min(1),
  urut: Joi.string().valid('terbaru', 'terlama').default('terbaru'),
  // Bulan masuk (WIB), mis. 2026-12: Transaksi pemilik tab Pengajuan memuat satu bulan saja.
  bulan: Joi.string()
    .pattern(/^\d{4}-(0[1-9]|1[0-2])$/)
    .messages({ 'string.pattern.base': 'bulan harus berformat YYYY-MM.' }),
  page: Joi.number().integer().min(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

const WIB = 7 * 3600_000;

/** '2026-12' → rentang diajukan_pada (UTC) untuk 1 Des 00.00 WIB s.d. sebelum 1 Jan 00.00 WIB. */
export function rentangBulanWib(bulan) {
  const [y, m] = bulan.split('-').map(Number);
  return { gte: new Date(Date.UTC(y, m - 1, 1) - WIB), lt: new Date(Date.UTC(y, m, 1) - WIB) };
}

/**
 * Syarat daftar pengajuan per status; dipakai juga oleh peringatan beranda supaya angkanya sama.
 * @param {string} [status] salah satu STATUS, 'akan_kedaluwarsa', atau 'ditolak_dibatalkan';
 *   kosong = semua
 */
export function saringanDaftar(status) {
  if (status === 'akan_kedaluwarsa') {
    const besok = new Date(Date.now() + 86_400_000);
    return { status: 'diterima', batas_kedatangan: { lte: besok } };
  }
  if (status === 'ditolak_dibatalkan') return { status: { in: ['ditolak', 'dibatalkan'] } };
  return status ? { status } : {};
}

/** Cari di kode PG, nama barang, nama/kode anggota (% _ [ dicari apa adanya). */
function saringCari(cari) {
  const kata = cari?.trim().replace(/[%_[]/g, '[$&]');
  if (!kata) return {};
  return {
    OR: [
      { kode: { contains: kata } },
      { nama_barang_snap: { contains: kata } },
      { anggota: { nama_sesuai_ktp: { contains: kata } } },
      { anggota: { kode_anggota: { contains: kata } } },
    ],
  };
}

export const reviewBody = Joi.object({
  aksi: Joi.string()
    .valid('terima', 'tolak')
    .required()
    .messages({ '*': 'Pilih terima atau tolak.' }),
  alasan: Joi.when('aksi', {
    is: 'tolak',
    then: Joi.string().trim().min(5).max(200).required(),
    otherwise: Joi.forbidden(),
  }).messages({ '*': 'Alasan penolakan wajib diisi (5–200 karakter).' }),
});

/** BR-13: batas kedatangan = hari ke-`hari` setelah diterima, pukul 23.59 WIB (16.59 UTC). */
export function batasKedatangan(diterima, hari) {
  const wib = new Date(diterima.getTime() + 7 * 3600_000);
  return new Date(
    Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate() + hari, 16, 59, 59),
  );
}

/** Banyaknya semua pengajuan per status (plus akan_kedaluwarsa & ditolak_dibatalkan). */
async function jumlahPerStatus() {
  const [perStatus, akan] = await Promise.all([
    prisma.pengajuanGadai.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.pengajuanGadai.count({ where: saringanDaftar('akan_kedaluwarsa') }),
  ]);
  const jumlah = Object.fromEntries(STATUS.map((s) => [s, 0]));
  for (const g of perStatus) jumlah[g.status] = g._count._all;
  jumlah.akan_kedaluwarsa = akan;
  jumlah.ditolak_dibatalkan = jumlah.ditolak + jumlah.dibatalkan;
  return jumlah;
}

/**
 * Daftar pengajuan untuk pengurus & pemilik. Dengan `page` (Pengajuan Masuk pengurus): 20 per
 * halaman seperti Pemantauan, plus `meta.jumlah` = banyaknya per status (tidak ikut tersaring
 * status/cari/jenis) untuk angka di tab. Tanpa `page`: semua baris; dengan `bulan` (YYYY-MM, WIB)
 * hanya bulan itu + `bulan_pertama` (Transaksi pemilik, tab Pengajuan).
 */
export async function daftarPengajuan({
  status,
  cari,
  jenis_barang_id,
  urut = 'terbaru',
  bulan,
  page,
  limit = 20,
}) {
  await tandaiKedaluwarsa();
  const where = {
    ...saringanDaftar(status),
    ...saringCari(cari),
    ...(jenis_barang_id && { jenis_barang_id }),
    ...(bulan && { diajukan_pada: rentangBulanWib(bulan) }),
  };
  const arah = urut === 'terlama' ? 'asc' : 'desc';
  const cariBaris = (lain) =>
    prisma.pengajuanGadai.findMany({
      where,
      orderBy: [{ diajukan_pada: arah }, { id: arah }],
      select: PILIH_PENGURUS,
      ...lain,
    });
  if (!page && bulan) {
    // Bulan pengajuan pertama (WIB) untuk pilihan bulan di layar, tanpa memuat semua baris.
    const [baris, awal] = await Promise.all([
      cariBaris(),
      prisma.pengajuanGadai.aggregate({ _min: { diajukan_pada: true } }),
    ]);
    const pertama = awal._min.diajukan_pada;
    return {
      pengajuan: baris.map(keJsonPengurus),
      bulan_pertama: pertama && new Date(pertama.getTime() + WIB).toISOString().slice(0, 7),
    };
  }
  if (!page) return { pengajuan: (await cariBaris()).map(keJsonPengurus) };

  const [total, baris, jumlah] = await Promise.all([
    prisma.pengajuanGadai.count({ where }),
    cariBaris({ skip: (page - 1) * limit, take: limit }),
    jumlahPerStatus(),
  ]);
  return {
    pengajuan: baris.map(keJsonPengurus),
    meta: { page, limit, total, total_halaman: Math.max(1, Math.ceil(total / limit)), jumlah },
  };
}

export async function detailPengajuan(kode) {
  await tandaiKedaluwarsa({ kode });
  const p = await prisma.pengajuanGadai.findUnique({ where: { kode }, select: PILIH_PENGURUS });
  if (!p) throw AppError.notFound('Pengajuan tidak ditemukan.');
  return keJsonPengurus(p);
}

const GRADE = ['A', 'B', 'C'];
const AKTIF = ['diajukan', 'diterima'];

/**
 * Detail untuk layar Review (Figma 16) & Peninjauan Barang (Figma 05):
 * - berkas: id foto & dokumen barang (BR-15), dimuat terpisah lewat GET /:kode/berkas/:id; tanpa KTP.
 * - saran: pinjaman disarankan per grade (BR-31, rumus hitung.js) supaya pengurus melihatnya
 *   sebelum menyimpan; angka final tetap dihitung ulang saat POST /:kode/peninjauan.
 * - pemeriksaan: status akun, pengajuan aktif vs maks (BR-13), batas hari kedatangan.
 */
export async function detailPengajuanDenganBerkas(kode) {
  await tandaiKedaluwarsa({ kode });
  const p = await prisma.pengajuanGadai.findUnique({
    where: { kode },
    select: {
      ...PILIH_PENGURUS,
      anggota_id: true,
      estimasi_taksiran: true,
      anggota: { select: { kode_anggota: true, nama_sesuai_ktp: true, status_akun: true } },
      jenis_barang: { select: { nama: true, satuan: true, dokumen_wajib: true } },
    },
  });
  if (!p) throw AppError.notFound('Pengajuan tidak ditemukan.');
  const [berkas, aktif, gadaiAktif, param] = await Promise.all([
    prisma.berkas.findMany({
      where: { entitas_id: p.id, entitas: { in: ENTITAS_BARANG } },
      orderBy: { id: 'asc' },
      select: { id: true, entitas: true, mime: true },
    }),
    prisma.pengajuanGadai.count({ where: { anggota_id: p.anggota_id, status: { in: AKTIF } } }),
    prisma.transaksiGadai.count({ where: { anggota_id: p.anggota_id, status: 'gadai_aktif' } }),
    bacaParameter([
      ...GRADE.map((g) => `faktor_grade_${g.toLowerCase()}`),
      'batas_kedatangan_hari',
      'maks_pengajuan_aktif',
    ]),
  ]);
  const pilih = (e) => berkas.filter((b) => b.entitas === e).map(({ id, mime }) => ({ id, mime }));
  const saran = Object.fromEntries(
    GRADE.map((g) => {
      const faktor = param[`faktor_grade_${g.toLowerCase()}`];
      const nilai = [Number(p.nilai_acuan_snap), Number(p.jumlah), faktor, Number(p.persen_snap)];
      return [g, { faktor, pinjaman: pinjamanDisarankan(...nilai) }];
    }),
  );
  return {
    ...keJsonPengurus(p),
    estimasi_taksiran: Number(p.estimasi_taksiran),
    // Daftar dokumen wajib dari Master Data, dicek saat cek fisik (Figma S-11).
    dokumen_wajib: p.jenis_barang.dokumen_wajib,
    berkas: { foto: pilih('foto_barang'), dokumen: pilih('dokumen_pendukung') },
    saran,
    pemeriksaan: {
      pengajuan_aktif: aktif,
      gadai_aktif: gadaiAktif,
      maks_pengajuan_aktif: param.maks_pengajuan_aktif,
      batas_kedatangan_hari: param.batas_kedatangan_hari,
    },
  };
}

/**
 * Isi satu foto/dokumen barang dari pengajuan mana pun (pengurus memeriksa sebelum review).
 * entitas & entitas_id dicek: id KTP atau berkas pengajuan lain dibalas 404.
 * @throws {AppError} 404 pengajuan/berkas tidak cocok
 */
export async function berkasPengajuan(kode, id) {
  const p = await prisma.pengajuanGadai.findUnique({ where: { kode }, select: { id: true } });
  const berkas =
    p &&
    (await prisma.berkas.findFirst({
      where: { id, entitas_id: p.id, entitas: { in: ENTITAS_BARANG } },
      select: { id: true },
    }));
  if (!berkas) throw AppError.notFound('Berkas tidak ditemukan.');
  return ambilBerkasPrivat(berkas.id);
}

/**
 * Terima → Diterima + batas kedatangan; Tolak → Ditolak (tahap review) + alasan.
 * @throws {AppError} 404 tidak ada, 409 status bukan Diajukan (sudah final/dibatalkan)
 */
export async function reviewPengajuan(penggunaId, kode, { aksi, alasan }, ip = '') {
  const sekarang = new Date();
  let data = { status: 'ditolak', alasan_tolak: alasan, tahap_tolak: 'review' };
  if (aksi === 'terima') {
    const { batas_kedatangan_hari } = await bacaParameter(['batas_kedatangan_hari']);
    data = {
      status: 'diterima',
      diterima_pada: sekarang,
      batas_kedatangan: batasKedatangan(sekarang, batas_kedatangan_hari),
    };
  }
  // Syarat status di WHERE supaya tidak bertabrakan dengan pembatalan anggota.
  const { count } = await prisma.pengajuanGadai.updateMany({
    where: { kode, status: 'diajukan' },
    data: { ...data, ditinjau_oleh: penggunaId, ditinjau_pada: sekarang },
  });
  if (count === 0) {
    const ada = await prisma.pengajuanGadai.findUnique({
      where: { kode },
      select: { status: true },
    });
    if (!ada) throw AppError.notFound('Pengajuan tidak ditemukan.');
    throw AppError.conflict(`Pengajuan sudah berstatus ${ada.status}, tidak bisa direview.`);
  }
  const [hasil, { id }] = await Promise.all([
    detailPengajuan(kode),
    prisma.pengajuanGadai.findUnique({ where: { kode }, select: { id: true } }),
  ]);
  await tulisAudit({
    pelakuId: penggunaId,
    ip,
    entitas: 'PengajuanGadai',
    entitasId: id,
    aksi: aksi === 'terima' ? 'review_terima' : 'review_tolak',
    lama: { status: 'diajukan' },
    baru: {
      status: data.status,
      ...(aksi === 'terima' ? { batas_kedatangan: data.batas_kedatangan } : { alasan }),
    },
  });
  await kirimNotifikasi(aksi === 'terima' ? 'pengajuan_diterima' : 'pengajuan_ditolak', kode);
  return hasil;
}

export const getDaftarPengurus = async (req, res, next) => {
  try {
    res.json(await daftarPengajuan(req.validated?.query ?? {}));
  } catch (err) {
    next(err);
  }
};
export const getDetailPengurus = async (req, res, next) => {
  try {
    res.json(await detailPengajuanDenganBerkas(req.validated.params.kode));
  } catch (err) {
    next(err);
  }
};
/** GET /api/v1/pengajuan/:kode/berkas/:id (pengurus): header sama dengan versi anggota. */
export const getBerkasPengurus = async (req, res, next) => {
  try {
    const { kode, id } = req.validated.params;
    const berkas = await berkasPengajuan(kode, id);
    // FR-46: akses pengurus ke foto/dokumen barang dicatat.
    await tulisAudit({
      pelakuId: req.user.id,
      ip: req.ip,
      entitas: 'Berkas',
      entitasId: berkas.id,
      aksi: 'akses_berkas',
      baru: { jenis: berkas.entitas, pengajuan: kode },
    });
    res.set({
      'Content-Type': berkas.mime,
      'Content-Disposition': `inline; filename="berkas-${berkas.id}"`,
      'Cache-Control': 'no-store, private',
      'X-Content-Type-Options': 'nosniff',
    });
    res.send(berkas.buffer);
  } catch (err) {
    next(err);
  }
};
export const patchReview = async (req, res, next) => {
  try {
    res.json(await reviewPengajuan(req.user.id, req.validated.params.kode, req.body, req.ip));
  } catch (err) {
    next(err);
  }
};
