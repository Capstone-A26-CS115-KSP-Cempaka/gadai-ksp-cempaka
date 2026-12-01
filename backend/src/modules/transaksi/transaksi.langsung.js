import Joi from 'joi';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { awalanKode, kodeBerikutnya } from '../../utils/kodeDokumen.js';
import { acuanBarang, bacaParameter } from '../katalog/katalog.service.js';
import { kirimNotifikasi } from '../notifikasi/notifikasi.service.js';
import { tandaiKedaluwarsa } from '../pengajuan/pengajuan.kedaluwarsa.js';
import {
  ringkasanPeninjauan,
  siapkanPeninjauan,
  simpanPeninjauan,
} from '../pengajuan/pengajuan.peninjauan.js';
import { pengajuanBody } from '../pengajuan/pengajuan.validation.js';
import { perbaruiPrediksi } from '../prediksi/prediksi.service.js';

/**
 * Gadai langsung di kantor tanpa pengajuan online (FR-06). Penanggung jawab: Daniel.
 * Pengajuan PG dibuat langsung Diterima di balik layar, lalu dipakai logika peninjauan yang sama
 * (simpanPeninjauan), semuanya dalam satu transaksi basis data.
 * shortcut: tanpa unggah foto/dokumen barang (barang diperiksa langsung); tambah bila diminta.
 */

const STATUS_AKTIF = ['diajukan', 'diterima']; // kuota BR-13, sama dengan pengajuan online

// Isian barang = formulir pengajuan (tanpa centang persetujuan), isian peninjauan = panel peninjauan.
export const gadaiLangsungBody = pengajuanBody
  .fork(['setuju', 'pinjaman_diminta'], (s) => s.forbidden())
  .keys({
    kode_anggota: Joi.string()
      .trim()
      .uppercase()
      .max(20)
      .required()
      .messages({ '*': 'Isi kode anggota.' }),
    // Aturan sama dengan peninjauanBody (yang bergantung pada `aksi`, jadi tidak bisa di-extract).
    pinjaman_disetujui: Joi.number()
      .integer()
      .positive()
      .required()
      .messages({ '*': 'Isi pinjaman disetujui (bilangan bulat > 0).' }),
    lokasi_barang: Joi.string()
      .trim()
      .min(1)
      .max(30)
      .required()
      .messages({ '*': 'Lokasi barang wajib diisi, maksimal 30 karakter.' }),
    grade_kondisi: Joi.string()
      .valid('A', 'B', 'C')
      .default('A')
      .messages({ '*': 'Grade kondisi A, B, atau C.' }),
    konfirmasi_di_atas_maks: Joi.boolean().default(false),
  });

/**
 * @param {{ id: number, ip: string }} pelaku pengurus
 * @param {object} data body yang lolos gadaiLangsungBody
 * @throws {AppError} 404 anggota/merek tidak ada; 403 anggota belum aktif; 400 isian tidak sesuai /
 *   di atas maks tanpa konfirmasi; 409 kuota pengajuan aktif penuh / bentrok nomor
 */
export async function gadaiLangsung(pelaku, data) {
  const anggota = await prisma.anggota.findUnique({
    where: { kode_anggota: data.kode_anggota },
    select: { id: true, status_akun: true, kode_anggota: true, nama_sesuai_ktp: true },
  });
  if (!anggota) throw AppError.notFound('Anggota dengan kode ini tidak ditemukan.');
  if (anggota.status_akun !== 'aktif') {
    throw AppError.forbidden('Akun anggota belum aktif, gadai belum bisa dibuat.');
  }

  const acuan = await acuanBarang({
    merek_id: data.merek_id,
    model_id: data.model_id,
    tahun: data.tahun_barang,
    jumlah: data.jumlah,
  });
  const salah = (field, message) =>
    AppError.badRequest('Data yang dikirim belum sesuai.', [{ field, message }]);
  if (acuan.jenis.id !== data.jenis_barang_id) {
    throw salah('merek_id', 'Merek tidak sesuai dengan jenis barang.');
  }
  if (acuan.jenis.pakai_tahun && data.model_id && !data.tahun_barang) {
    throw salah('tahun_barang', 'Isi tahun barang.');
  }

  const sekarang = new Date();
  // Snapshot sama dengan pengajuan online (BR-16). pinjaman_diminta dibatasi maks karena CHECK DB;
  // pinjaman di atas maks tetap bisa disetujui lewat konfirmasi (BR-08).
  const p = {
    anggota_id: anggota.id,
    jenis_barang_id: data.jenis_barang_id,
    merek_id: data.merek_id,
    nilai_acuan_model_id: acuan.nilai_acuan_model_id,
    tahun_barang: data.tahun_barang ?? null,
    jumlah: data.jumlah,
    deskripsi: data.deskripsi,
    nama_barang_snap: acuan.nama_barang,
    nilai_acuan_snap: BigInt(acuan.nilai_acuan),
    persen_snap: acuan.persen,
    sumber_acuan: acuan.sumber_acuan,
    estimasi_taksiran: BigInt(acuan.taksiran),
    pinjaman_maks: BigInt(acuan.pinjaman_maks),
    pinjaman_min: BigInt(acuan.pinjaman_min),
    pinjaman_diminta: BigInt(Math.min(data.pinjaman_disetujui, acuan.pinjaman_maks)),
    estimasi_bunga: BigInt(acuan.estimasi_bunga),
  };
  const h = await siapkanPeninjauan(p, data);
  const { maks_pengajuan_aktif: maksAktif } = await bacaParameter(['maks_pengajuan_aktif']);
  await tandaiKedaluwarsa({ anggota_id: anggota.id }); // yang kedaluwarsa tidak dihitung kuota

  let t;
  let kodePg;
  try {
    t = await prisma.$transaction(async (tx) => {
      // Kunci baris anggota: dua gadai langsung untuk anggota yang sama dihitung bergantian.
      await tx.$queryRaw`SELECT id FROM Anggota WITH (UPDLOCK, ROWLOCK) WHERE id = ${anggota.id}`;
      const aktif = await tx.pengajuanGadai.count({
        where: { anggota_id: anggota.id, status: { in: STATUS_AKTIF } },
      });
      if (aktif >= maksAktif) {
        throw AppError.conflict(
          `Anggota sudah punya ${aktif} pengajuan berstatus Diajukan atau Diterima (maksimal ${maksAktif}). Selesaikan salah satu dulu.`,
        );
      }

      const awalan = awalanKode('PG', sekarang);
      const terakhir = await tx.pengajuanGadai.findFirst({
        where: { kode: { startsWith: awalan } },
        orderBy: { kode: 'desc' },
        select: { kode: true },
      });
      kodePg = kodeBerikutnya(awalan, terakhir?.kode ?? null);
      const pengajuan = await tx.pengajuanGadai.create({
        data: {
          ...p,
          kode: kodePg,
          setuju_ketentuan: true,
          status: 'diterima',
          diajukan_pada: sekarang,
          diterima_pada: sekarang,
          batas_kedatangan: sekarang, // barang sudah di kantor
          sumber_data: 'asli',
        },
        select: { id: true },
      });
      // CHECK DB transaksi: pinjaman_disetujui ≤ pinjaman_diminta. Di gadai langsung yang diminta
      // = yang disetujui; di baris pengajuan tetap dibatasi maks (CHECK pengajuan).
      const pDiminta = {
        ...p,
        id: pengajuan.id,
        kode: kodePg,
        pinjaman_diminta: BigInt(data.pinjaman_disetujui),
      };
      return simpanPeninjauan(tx, pDiminta, data, h, {
        penggunaId: pelaku.id,
        ip: pelaku.ip,
        sekarang,
      });
    });
  } catch (err) {
    if (err.code === 'P2002') {
      throw AppError.conflict('Nomor pengajuan/transaksi bentrok, silakan coba lagi.');
    }
    throw err;
  }

  await kirimNotifikasi('gadai_aktif', t.kode);
  perbaruiPrediksi(t.id); // FR-19, tidak ditunggu
  const hasil = ringkasanPeninjauan({ ...p, kode: kodePg }, data, h, t, sekarang);
  // Nama anggota di ringkasan supaya pengurus bisa memastikan gadai masuk ke orang yang benar.
  hasil.transaksi.anggota = { kode_anggota: anggota.kode_anggota, nama: anggota.nama_sesuai_ktp };
  return hasil;
}

/** POST /api/v1/transaksi (pengurus, FR-06) */
export async function postGadaiLangsung(req, res, next) {
  try {
    const pelaku = { id: req.user.id, ip: req.ip ?? '' };
    res.status(201).json(await gadaiLangsung(pelaku, req.body));
  } catch (err) {
    next(err);
  }
}
