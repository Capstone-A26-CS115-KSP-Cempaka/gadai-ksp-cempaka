import Joi from 'joi';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { bacaParameter } from '../katalog/katalog.service.js';
import { kirimNotifikasi } from '../notifikasi/notifikasi.service.js';
import { PILIH, keJson } from './pengajuan.service.js';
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
export const daftarQuery = Joi.object({
  status: Joi.string().valid(...STATUS, 'akan_kedaluwarsa'),
});

/**
 * Syarat daftar pengajuan per status; dipakai juga oleh peringatan beranda supaya angkanya sama.
 * @param {string} [status] salah satu STATUS atau 'akan_kedaluwarsa'; kosong = semua
 */
export function saringanDaftar(status) {
  if (status === 'akan_kedaluwarsa') {
    const besok = new Date(Date.now() + 86_400_000);
    return { status: 'diterima', batas_kedatangan: { lte: besok } };
  }
  return status ? { status } : {};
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

export async function daftarPengajuan({ status }) {
  await tandaiKedaluwarsa();
  const baris = await prisma.pengajuanGadai.findMany({
    where: saringanDaftar(status),
    orderBy: { diajukan_pada: 'desc' },
    select: PILIH_PENGURUS,
  });
  return { pengajuan: baris.map(keJsonPengurus) };
}

export async function detailPengajuan(kode) {
  await tandaiKedaluwarsa({ kode });
  const p = await prisma.pengajuanGadai.findUnique({ where: { kode }, select: PILIH_PENGURUS });
  if (!p) throw AppError.notFound('Pengajuan tidak ditemukan.');
  return keJsonPengurus(p);
}

/**
 * Terima → Diterima + batas kedatangan; Tolak → Ditolak (tahap review) + alasan.
 * @throws {AppError} 404 tidak ada, 409 status bukan Diajukan (sudah final/dibatalkan)
 */
export async function reviewPengajuan(penggunaId, kode, { aksi, alasan }) {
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
  await kirimNotifikasi(aksi === 'terima' ? 'pengajuan_diterima' : 'pengajuan_ditolak', kode);
  return detailPengajuan(kode);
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
    res.json(await detailPengajuan(req.validated.params.kode));
  } catch (err) {
    next(err);
  }
};
export const patchReview = async (req, res, next) => {
  try {
    res.json(await reviewPengajuan(req.user.id, req.validated.params.kode, req.body));
  } catch (err) {
    next(err);
  }
};
