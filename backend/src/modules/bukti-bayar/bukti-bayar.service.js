import crypto from 'node:crypto';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { encryptBuffer } from '../../utils/crypto.js';
import { biayaTebus, bungaBulanan, jatuhTempo } from '../../utils/hitung.js';
import { jenisBerkas } from '../../utils/jenisBerkas.js';
import { awalanKode, kodeBerikutnya } from '../../utils/kodeDokumen.js';
import { ambilBerkasPrivat } from '../berkas/berkas.service.js';
import { cekDuplikat } from './bukti-bayar.verifikasi.js';
import { tanggalWib } from '../pengajuan/pengajuan.peninjauan.js';

/**
 * Tagihan, unggah bukti transfer, dan status bukti untuk anggota (FR-47, FR-49, BR-22 – BR-27).
 * Modul: bukti-bayar · Penanggung jawab: Hafizh
 * Daftar untuk pengurus serta terima/tolak bukti (FR-48) milik Daniel. Unggah saja tidak mengubah
 * jatuh tempo atau mencatat pembayaran.
 */

const iso = (d) => d.toISOString().slice(0, 10);
const rupiah = (n) => `Rp${n.toLocaleString('id-ID')}`;
const salah = (field, message) =>
  AppError.badRequest('Data yang dikirim belum sesuai.', [{ field, message }]);

const PILIH_GADAI = {
  id: true,
  kode: true,
  status: true,
  pinjaman_disetujui: true,
  bunga_persen: true,
  tanggal_gadai: true,
  pembayaran_bunga: {
    where: { status: 'valid' }, // pembayaran batal tidak dihitung (BR-09)
    orderBy: { bulan_sampai: 'desc' },
    take: 1,
    select: { bulan_sampai: true },
  },
};

/** Gadai milik anggota yang masuk; milik orang lain dibalas 404 seperti Gadai Saya. */
async function gadaiSaya(db, penggunaId, kode) {
  const t = await db.transaksiGadai.findFirst({
    where: { kode, anggota: { pengguna_id: penggunaId } },
    select: PILIH_GADAI,
  });
  if (!t) throw AppError.notFound('Gadai tidak ditemukan.');
  return t;
}

function pastikanAktif(t) {
  if (t.status !== 'gadai_aktif') {
    throw AppError.conflict('Gadai ini sudah selesai, pembayaran tidak bisa dikirim lagi.');
  }
}

/**
 * Tagihan bunga atau tebus per tanggal transfer, memakai rumus yang sama dengan loket (BR-02, BR-05, BR-25).
 * @param {object} t gadai dengan bentuk PILIH_GADAI
 * @param {{ jenis: 'bunga'|'tebus', jumlah_bulan?: number, tanggal?: string }} pilihan
 * @param {Date} [sekarang]
 * @returns {{ jenis: string, tanggal: string, pokok: number, bunga: number, nominal: number,
 *   jumlah_bulan: number, bulan_dari: number|null, bulan_sampai: number|null,
 *   jatuh_tempo_baru: string|null }} jatuh_tempo_baru = jatuh tempo setelah bunga ini dibayar (BR-03)
 * @throws {AppError} 400 tanggal sebelum tanggal gadai
 */
export function hitungTagihan(t, { jenis, jumlah_bulan, tanggal }, sekarang = new Date()) {
  const pinjaman = Number(t.pinjaman_disetujui);
  const bungaPersen = Number(t.bunga_persen);
  const tanggalGadai = tanggalWib(t.tanggal_gadai);
  const hari = tanggal ? new Date(`${tanggal}T00:00:00Z`) : tanggalWib(sekarang);
  if (hari < tanggalGadai) {
    throw salah(
      'tanggal_transfer',
      `Tanggal transfer tidak boleh sebelum tanggal gadai ${iso(tanggalGadai)}.`,
    );
  }

  const terbayar = t.pembayaran_bunga[0]?.bulan_sampai ?? 0;
  const pokok = jenis === 'tebus' ? pinjaman : 0;
  const bulan =
    jenis === 'tebus'
      ? biayaTebus({ pinjaman, bungaPersen, tanggalGadai, hari, bulanTerbayar: terbayar })
          .bulan_tertunggak
      : jumlah_bulan;
  const bunga = bungaBulanan(pinjaman, bungaPersen) * bulan;
  return {
    jenis,
    tanggal: iso(hari),
    pokok,
    bunga,
    nominal: pokok + bunga,
    jumlah_bulan: bulan,
    bulan_dari: bulan ? terbayar + 1 : null,
    bulan_sampai: bulan ? terbayar + bulan : null,
    jatuh_tempo_baru: jenis === 'bunga' ? iso(jatuhTempo(tanggalGadai, terbayar + bulan)) : null,
  };
}

/**
 * Tagihan satu gadai milik anggota yang masuk.
 * @throws {AppError} 404 bukan miliknya, 409 gadai sudah selesai
 */
export async function tagihanSaya(penggunaId, kode, pilihan) {
  const t = await gadaiSaya(prisma, penggunaId, kode);
  pastikanAktif(t);
  return { kode, ...hitungTagihan(t, pilihan) };
}

/**
 * Menyimpan bukti berstatus menunggu beserta gambarnya (privat & terenkripsi).
 * @param {number} penggunaId
 * @param {string} kode GD-YYMM-NNNN
 * @param {object} data body yang lolos Joi (buktiBody)
 * @param {{ buffer: Buffer, size: number }} gambar isi sudah dicek controller (JPG/PNG)
 * @returns {Promise<{ kode: string, status: 'menunggu', nominal_tagihan: number }>}
 * @throws {AppError} 400 nominal/rekening/tanggal salah atau bukti sudah pernah dipakai,
 *   404 bukan miliknya, 409 gadai selesai atau masih ada bukti menunggu
 */
export async function unggahBukti(penggunaId, kode, data, gambar) {
  const { id } = await gadaiSaya(prisma, penggunaId, kode);
  const isi = encryptBuffer(gambar.buffer);
  const sha256 = crypto.createHash('sha256').update(gambar.buffer).digest('hex');
  const tanggal = new Date(`${data.tanggal_transfer}T00:00:00Z`);
  const noRef = data.no_referensi || null;

  try {
    return await prisma.$transaction(async (tx) => {
      // Baris gadai dikunci sampai selesai: dua kiriman bersamaan diproses bergantian,
      // jadi yang kedua pasti melihat bukti pertama (BR-24).
      const { count } = await tx.transaksiGadai.updateMany({
        where: { id, status: 'gadai_aktif' },
        data: { status: 'gadai_aktif' },
      });
      const t = await gadaiSaya(tx, penggunaId, kode);
      if (count === 0) pastikanAktif(t);

      const menunggu = await tx.buktiPembayaran.count({
        where: { transaksi_id: id, status: 'menunggu' },
      });
      if (menunggu) {
        throw AppError.conflict(
          'Masih ada bukti yang menunggu verifikasi untuk gadai ini. Tunggu diperiksa Pengurus.',
        );
      }

      const rekening = await tx.rekeningKoperasi.findFirst({
        where: { id: data.rekening_tujuan_id, aktif: true },
        select: { id: true },
      });
      if (!rekening) {
        throw salah('rekening_tujuan_id', 'Rekening tujuan tidak tersedia. Pilih rekening lain.');
      }

      const tagihan = hitungTagihan(t, { ...data, tanggal: data.tanggal_transfer });
      if (data.nominal_transfer !== tagihan.nominal) {
        throw salah(
          'nominal_transfer',
          data.nominal_transfer < tagihan.nominal
            ? `Nominal kurang. Dana yang diterima koperasi harus ${rupiah(tagihan.nominal)}, biaya admin bank ditanggung anggota.`
            : `Nominal lebih dari tagihan. Dana yang diterima koperasi harus ${rupiah(tagihan.nominal)}.`,
        );
      }

      // Bukti yang sama (gambar, atau nominal + tanggal + no. referensi) tidak boleh dipakai dua kali.
      // Kode bukti lain tidak disebut: bisa milik anggota lain.
      await cekDuplikat(tx, { sha256, nominal: data.nominal_transfer, tanggal, noRef }).catch(
        (err) => {
          throw err.status === 409
            ? salah('gambar', 'Bukti transfer ini sudah pernah dikirim. Unggah bukti yang lain.')
            : err;
        },
      );

      const berkas = await tx.berkas.create({
        data: {
          entitas: 'bukti_transfer',
          entitas_id: 0, // diisi id bukti di bawah
          nama_acak: crypto.randomBytes(16).toString('hex'),
          mime: jenisBerkas(gambar.buffer),
          ukuran: gambar.size,
          isi,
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
      const bukti = await tx.buktiPembayaran.create({
        data: {
          kode: kodeBerikutnya(awalan, terakhir?.kode ?? null),
          transaksi_id: id,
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
          nama_pengirim: data.nama_pengirim || null,
          no_referensi: noRef,
          status: 'menunggu',
        },
        select: { id: true, kode: true },
      });
      await tx.berkas.update({ where: { id: berkas.id }, data: { entitas_id: bukti.id } });

      return { kode: bukti.kode, status: 'menunggu', nominal_tagihan: tagihan.nominal };
    });
  } catch (err) {
    // shortcut: dua anggota berebut nomor BP di detik yang sama dibalas 409 agar dikirim ulang.
    if (err.code === 'P2002') {
      throw AppError.conflict('Bukti sedang diproses bersamaan. Coba kirim ulang.');
    }
    throw err;
  }
}

/**
 * Bukti milik anggota yang masuk, terbaru dulu (FR-49).
 * @param {number} penggunaId
 * @param {string} [kodeGadai] hanya untuk satu gadai
 */
export async function daftarBuktiSaya(penggunaId, kodeGadai) {
  const baris = await prisma.buktiPembayaran.findMany({
    where: {
      transaksi: { anggota: { pengguna_id: penggunaId }, ...(kodeGadai && { kode: kodeGadai }) },
    },
    orderBy: { id: 'desc' },
    select: {
      id: true,
      kode: true,
      jenis: true,
      jumlah_bulan: true,
      bulan_dari: true,
      bulan_sampai: true,
      nominal_transfer: true,
      tanggal_transfer: true,
      catatan: true,
      nama_pengirim: true,
      no_referensi: true,
      sumber: true,
      status: true,
      alasan_tolak: true,
      diverifikasi_pada: true,
      dibuat_pada: true,
      transaksi: { select: { kode: true, nama_barang_snap: true } },
      rekening_tujuan: { select: { nama_bank: true, nomor_rekening: true } },
      pembayaran_bunga: { select: { kode_kuitansi: true, status: true } },
      penebusan: { select: { kode_kuitansi: true, status: true } },
    },
  });
  return baris.map(({ transaksi, rekening_tujuan, pembayaran_bunga, penebusan, ...b }) => {
    const hasil = pembayaran_bunga ?? penebusan; // bukti bunga punya pembayaran, bukti tebus punya penebusan
    return {
      ...b,
      nominal_transfer: Number(b.nominal_transfer),
      tanggal_transfer: iso(b.tanggal_transfer),
      kode_gadai: transaksi.kode,
      nama_barang: transaksi.nama_barang_snap,
      rekening: `${rekening_tujuan.nama_bank} · ${rekening_tujuan.nomor_rekening}`,
      kode_kuitansi: hasil?.kode_kuitansi ?? null,
      // Bukti diterima tetapi pembayaran/penebusannya kemudian dibatalkan pengurus (FR-16).
      pembayaran_dibatalkan: hasil?.status === 'batal',
    };
  });
}

/**
 * Gambar bukti untuk pengurus atau anggota yang mengunggahnya (FR-48, BR-26).
 * @param {{ id: number, peran: string }} user isi token
 * @param {number} id id bukti
 * @throws {AppError} 404 tidak ada, 403 bukti milik anggota lain
 */
export async function gambarBukti(user, id) {
  const bukti = await prisma.buktiPembayaran.findUnique({
    where: { id },
    select: {
      berkas_id: true,
      transaksi: { select: { anggota: { select: { pengguna_id: true } } } },
    },
  });
  if (!bukti) throw AppError.notFound('Bukti tidak ditemukan.');
  if (user.peran !== 'pengurus' && bukti.transaksi.anggota.pengguna_id !== user.id) {
    throw AppError.forbidden();
  }
  return ambilBerkasPrivat(bukti.berkas_id);
}
