import crypto from 'node:crypto';
import Joi from 'joi';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { encryptBuffer } from '../../utils/crypto.js';
import { jenisBerkas } from '../../utils/jenisBerkas.js';
import { galatTipe, tipeDiizinkan } from '../../middlewares/upload.js';
import { awalanKode, kodeBerikutnya } from '../../utils/kodeDokumen.js';
import { tanpaBuktiMenunggu } from '../transaksi/transaksi.service.js';
import { buktiBody } from './bukti-bayar.validation.js';
import { hitungTagihan } from './bukti-bayar.service.js';
import { cekDuplikat, verifikasiBukti } from './bukti-bayar.verifikasi.js';

/**
 * Transfer di tempat (P3t → P4t): anggota datang membawa bukti transfer, pengurus memotretnya,
 * mencocokkan isi bukti dengan sistem, memastikan dana di mutasi, lalu menyimpan.
 * Bukti disimpan sebagai BuktiPembayaran (sumber 'loket') lalu langsung diterima lewat jalur
 * verifikasi yang sama dengan bukti dari aplikasi anggota (FR-48).
 * Penanggung jawab: Daniel.
 */

const centang = Joi.boolean().valid(true);

/** Multipart: semua nilai datang sebagai teks; Joi mengubah "true"/"120000" ke tipe aslinya. */
export const loketBody = buktiBody
  .keys({
    // Tagihan yang dilihat pengurus; dihitung ulang server.
    nominal: Joi.number()
      .integer()
      .positive()
      .required()
      .messages({ '*': 'Nominal tagihan wajib dikirim.' }),
    nama_pengirim: Joi.string()
      .trim()
      .min(2)
      .max(100)
      .required()
      .messages({ '*': 'Isi nama pengirim sesuai bukti.' }),
    no_referensi: Joi.string()
      .trim()
      .max(40)
      .allow('')
      .messages({ '*': 'No. referensi maksimal 40 karakter.' }),
    mutasi_dikonfirmasi: centang
      .required()
      .messages({ '*': 'Centang "Dana sudah masuk di mutasi" sebelum menyimpan.' }),
    jam_mutasi: Joi.string()
      .pattern(/^([01]\d|2[0-3]):[0-5]\d$/)
      .required()
      .messages({ '*': 'Isi jam di mutasi (JJ:MM).' }),
    serah_terima_identitas: Joi.when('jenis', { is: 'tebus', then: centang.required() }),
    serah_terima_barang: Joi.when('jenis', { is: 'tebus', then: centang.required() }),
    serah_terima_kondisi: Joi.when('jenis', { is: 'tebus', then: centang.required() }),
  })
  .messages({
    'any.required': 'Lengkapi isian yang wajib.',
  });

const PILIH = {
  id: true,
  kode: true,
  status: true,
  pinjaman_disetujui: true,
  bunga_persen: true,
  tanggal_gadai: true,
  pembayaran_bunga: {
    where: { status: 'valid' },
    orderBy: { bulan_sampai: 'desc' },
    take: 1,
    select: { bulan_sampai: true },
  },
};

const rupiah = (n) => `Rp${n.toLocaleString('id-ID')}`;

/**
 * @param {{ id: number, ip: string }} pelaku pengurus
 * @param {{ buffer: Buffer, size: number }} gambar JPG/PNG, sudah dicek handler
 * @throws {AppError} 404; 409 bukan Gadai Aktif / bukti menunggu / nominal beda / duplikat; 400
 */
export async function bayarTransferLoket(pelaku, kode, data, gambar) {
  const t = await prisma.transaksiGadai.findUnique({ where: { kode }, select: PILIH });
  if (!t) throw AppError.notFound('Transaksi tidak ditemukan.');
  if (t.status !== 'gadai_aktif') {
    throw AppError.conflict(`Transaksi berstatus ${t.status}, pembayaran tidak bisa dicatat.`);
  }
  const tagihan = hitungTagihan(t, { ...data, tanggal: data.tanggal_transfer });
  if (data.nominal !== tagihan.nominal) {
    throw AppError.conflict(
      `Tagihan sudah berubah menjadi ${rupiah(tagihan.nominal)}. Muat ulang lalu coba lagi.`,
    );
  }
  // Tidak ada pembayaran sebagian: nominal di bukti harus sama persis dengan tagihan.
  if (data.nominal_transfer !== tagihan.nominal) {
    throw AppError.conflict(
      `Nominal di bukti ${rupiah(data.nominal_transfer)} tidak sama dengan tagihan ${rupiah(tagihan.nominal)}. Tolak atau minta bukti ulang.`,
    );
  }
  const sha256 = crypto.createHash('sha256').update(gambar.buffer).digest('hex');
  const tanggal = new Date(`${data.tanggal_transfer}T00:00:00Z`);
  const noRef = data.no_referensi || null;

  const bukti = await prisma
    .$transaction(async (tx) => {
      await tanpaBuktiMenunggu(tx, t);
      await cekDuplikat(tx, { sha256, nominal: data.nominal_transfer, tanggal, noRef });
      const rekening = await tx.rekeningKoperasi.findFirst({
        where: { id: data.rekening_tujuan_id, aktif: true },
        select: { id: true },
      });
      if (!rekening) {
        throw AppError.badRequest('Data yang dikirim belum sesuai.', [
          { field: 'rekening_tujuan_id', message: 'Rekening tujuan tidak tersedia.' },
        ]);
      }
      const berkas = await tx.berkas.create({
        data: {
          entitas: 'bukti_transfer',
          entitas_id: 0,
          nama_acak: crypto.randomBytes(16).toString('hex'),
          mime: jenisBerkas(gambar.buffer),
          ukuran: gambar.size,
          isi: encryptBuffer(gambar.buffer),
          sha256,
        },
        select: { id: true },
      });
      const awalan = awalanKode('BP');
      const terakhir = await tx.buktiPembayaran.findFirst({
        where: { kode: { startsWith: awalan } },
        orderBy: { kode: 'desc' },
        select: { kode: true },
      });
      const bunga = data.jenis === 'bunga';
      const b = await tx.buktiPembayaran.create({
        data: {
          kode: kodeBerikutnya(awalan, terakhir?.kode ?? null),
          transaksi_id: t.id,
          rekening_tujuan_id: rekening.id,
          berkas_id: berkas.id,
          jenis: data.jenis,
          jumlah_bulan: bunga ? tagihan.jumlah_bulan : null,
          bulan_dari: bunga ? tagihan.bulan_dari : null,
          bulan_sampai: bunga ? tagihan.bulan_sampai : null,
          nominal_tagihan_snap: BigInt(tagihan.nominal),
          nominal_transfer: BigInt(data.nominal_transfer),
          tanggal_transfer: tanggal,
          catatan: data.catatan || null,
          nama_pengirim: data.nama_pengirim,
          no_referensi: noRef,
          sumber: 'loket',
          status: 'menunggu',
        },
        select: { id: true },
      });
      await tx.berkas.update({ where: { id: berkas.id }, data: { entitas_id: b.id } });
      return b;
    })
    .catch((err) => {
      if (err.code === 'P2002')
        throw AppError.conflict('Bukti sedang diproses bersamaan. Coba lagi.');
      throw err;
    });

  // shortcut: simpan bukti & terima = dua transaksi basis data (verifikasi punya $transaction
  // sendiri). Bila terima gagal, bukti tetap Menunggu dan muncul di tab Verifikasi transfer.
  return verifikasiBukti(pelaku, bukti.id, {
    aksi: 'terima',
    mutasi_dikonfirmasi: true,
    jam_mutasi: data.jam_mutasi,
  });
}

/** POST /api/v1/transaksi/:kode/bayar-transfer (pengurus, multipart `gambar`) */
export async function postBayarTransfer(req, res, next) {
  try {
    if (!req.file) {
      throw AppError.badRequest('Data yang dikirim belum sesuai.', [
        { field: 'gambar', message: 'Foto atau unggah bukti transfer.' },
      ]);
    }
    if (!tipeDiizinkan('gambar').includes(jenisBerkas(req.file.buffer))) {
      throw galatTipe('gambar');
    }
    const pelaku = { id: req.user.id, ip: req.ip ?? '' };
    const data = await bayarTransferLoket(pelaku, req.validated.params.kode, req.body, req.file);
    res.status(201).json({ data });
  } catch (err) {
    next(err);
  }
}
