import Joi from 'joi';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { perbaruiPrediksi } from '../prediksi/prediksi.service.js';
import {
  keJsonBukti,
  PILIH_BUKTI,
  PILIH_SIMPAN,
  simpanBayar,
  simpanTebus,
  waktuBayar,
} from '../transaksi/transaksi.service.js';

/**
 * Verifikasi bukti transfer oleh pengurus (FR-48, BR-22 s.d. BR-26).
 * Terima = langsung mencatat bunga (FR-13) atau penebusan (FR-15) dalam satu transaksi basis data.
 * Penanggung jawab: Daniel. (Unggah bukti oleh anggota: Hafizh.)
 */

const rupiah = (n) => `Rp${n.toLocaleString('id-ID')}`;

export const daftarQuery = Joi.object({
  status: Joi.string()
    .valid('menunggu', 'diterima', 'ditolak')
    .default('menunggu')
    .messages({ '*': 'Status menunggu, diterima, atau ditolak.' }),
});

export const idParams = Joi.object({
  id: Joi.number().integer().positive().required().messages({ '*': 'Bukti tidak valid.' }),
});

export const verifikasiBody = Joi.object({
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

/**
 * Daftar bukti per status (bawaan Menunggu, terlama dulu) untuk penanda "Bukti menunggu".
 * @param {{ status: string }} query
 */
export async function daftarBukti({ status }) {
  const baris = await prisma.buktiPembayaran.findMany({
    where: { status },
    orderBy: { dibuat_pada: status === 'menunggu' ? 'asc' : 'desc' },
    take: 100,
    select: {
      ...PILIH_BUKTI,
      transaksi: {
        select: {
          kode: true,
          nama_barang_snap: true,
          anggota: { select: { nama_sesuai_ktp: true } },
        },
      },
    },
  });
  return baris.map((b) => ({
    ...keJsonBukti(b),
    transaksi: {
      kode: b.transaksi.kode,
      nama_barang: b.transaksi.nama_barang_snap,
      anggota: b.transaksi.anggota.nama_sesuai_ktp,
    },
  }));
}

const sudahDiproses = () => AppError.conflict('Bukti ini sudah diverifikasi. Muat ulang halaman.');
const tolakSaja = (pesan) => AppError.conflict(`${pesan} Tolak bukti ini dengan alasan.`);

/** Notifikasi ke anggota pemilik transaksi; dilewati bila anggota belum punya akun. */
function notifikasi(tx, penggunaId, kode, judul, pesan) {
  if (!penggunaId) return null;
  return tx.notifikasi.create({
    data: {
      pengguna_id: penggunaId,
      jenis: 'bukti_transfer',
      judul,
      pesan,
      tautan: `/anggota/gadai/${kode}`,
    },
  });
}

/**
 * Terima atau tolak satu bukti Menunggu.
 * @param {number} penggunaId pengurus verifikator
 * @param {number} id id bukti
 * @param {{ aksi: 'terima'|'tolak', alasan?: string }} body
 * @throws {AppError} 404; 409 bukan Menunggu / diproses bersamaan / transaksi bukan Gadai Aktif /
 *   nominal tidak sama tagihan (BR-23) / tagihan berubah sejak diunggah
 */
export async function verifikasiBukti(penggunaId, id, body) {
  const b = await prisma.buktiPembayaran.findUnique({
    where: { id },
    select: {
      ...PILIH_BUKTI,
      transaksi: {
        select: { ...PILIH_SIMPAN, anggota: { select: { pengguna_id: true } } },
      },
    },
  });
  if (!b) throw AppError.notFound('Bukti tidak ditemukan.');
  if (b.status !== 'menunggu') throw sudahDiproses();

  const t = b.transaksi;
  const pemilik = t.anggota.pengguna_id;
  const verifikator = { diverifikasi_oleh: penggunaId, diverifikasi_pada: new Date() };
  // Syarat status Menunggu di WHERE: terima dua kali / dua pengurus bersamaan → hanya satu yang lolos.
  const tandai = async (tx, data) => {
    const { count } = await tx.buktiPembayaran.updateMany({
      where: { id, status: 'menunggu' },
      data: { ...data, ...verifikator },
    });
    if (count === 0) throw sudahDiproses();
  };

  if (body.aksi === 'tolak') {
    return prisma.$transaction(async (tx) => {
      await tandai(tx, { status: 'ditolak', alasan_tolak: body.alasan });
      await notifikasi(
        tx,
        pemilik,
        t.kode,
        'Bukti transfer ditolak',
        `Bukti ${b.kode} untuk ${t.kode} ditolak: ${body.alasan}`,
      );
      return { id, kode: b.kode, status: 'ditolak', alasan_tolak: body.alasan };
    });
  }

  if (t.status !== 'gadai_aktif') {
    throw tolakSaja(`Transaksi ${t.kode} sudah berstatus ${t.status}.`);
  }
  if (b.nominal_transfer !== b.nominal_tagihan_snap) {
    throw tolakSaja(
      `Nominal transfer ${rupiah(Number(b.nominal_transfer))} tidak sama dengan tagihan ${rupiah(
        Number(b.nominal_tagihan_snap),
      )} (BR-23).`,
    );
  }
  // BR-25: dihitung dari tanggal transfer; tidak lebih awal dari jam gadai (CHECK tebus).
  const waktu = new Date(
    Math.max(
      waktuBayar(b.tanggal_transfer.toISOString().slice(0, 10), new Date()),
      t.tanggal_gadai,
    ),
  );

  try {
    const diterima = await prisma.$transaction(async (tx) => {
      await tandai(tx, { status: 'diterima' });
      const hasil =
        b.jenis === 'bunga'
          ? await simpanBayar(tx, t, {
              jumlah_bulan: b.jumlah_bulan,
              waktu,
              metode: 'transfer',
              penggunaId,
              buktiId: id,
              bulanDari: b.bulan_dari ?? undefined,
            })
          : await simpanTebus(tx, t, {
              waktu,
              metode: 'transfer',
              biayaDiharapkan: Number(b.nominal_tagihan_snap),
            });
      await notifikasi(
        tx,
        pemilik,
        t.kode,
        'Bukti transfer diterima',
        b.jenis === 'bunga'
          ? `Pembayaran bunga ${t.kode} tercatat, kuitansi ${hasil.kuitansi}.`
          : `Penebusan ${t.kode} tercatat. Barang bisa diambil di kantor koperasi.`,
      );
      return { id, kode: b.kode, status: 'diterima', jenis: b.jenis, hasil };
    });
    if (b.jenis === 'bunga') perbaruiPrediksi(t.id); // FR-19, tidak ditunggu; tebus = gadai selesai
    return diterima;
  } catch (err) {
    // Tagihan berubah sejak bukti diunggah (mis. sudah dibayar tunai): arahkan ke tolak.
    if (err.status === 409 && /baru saja berubah/.test(err.message)) {
      throw tolakSaja('Tagihan transaksi sudah berubah sejak bukti diunggah.');
    }
    throw err;
  }
}

/** GET /api/v1/bukti-bayar */
export async function getDaftarBukti(req, res, next) {
  try {
    res.json({ data: await daftarBukti(req.validated.query) });
  } catch (err) {
    next(err);
  }
}

/** PATCH /api/v1/bukti-bayar/:id */
export async function patchVerifikasi(req, res, next) {
  try {
    res.json({ data: await verifikasiBukti(req.user.id, req.validated.params.id, req.body) });
  } catch (err) {
    next(err);
  }
}
