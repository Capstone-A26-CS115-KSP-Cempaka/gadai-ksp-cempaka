import Joi from 'joi';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { perbaruiPrediksi } from '../prediksi/prediksi.service.js';
import {
  catatAudit,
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

// selesai_hari_ini = diterima/ditolak yang diverifikasi hari ini (WIB), untuk "Selesai hari ini".
export const daftarQuery = Joi.object({
  status: Joi.string()
    .valid('menunggu', 'diterima', 'ditolak', 'selesai_hari_ini')
    .default('menunggu')
    .messages({ '*': 'Status menunggu, diterima, ditolak, atau selesai_hari_ini.' }),
  // Per halaman seperti Pemantauan; tanpa page = daftar lama (maks. 100 baris).
  page: Joi.number().integer().min(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

const WIB = 7 * 3600_000;
/** Pukul 00.00 WIB hari ini, dalam UTC. */
function awalHariIniWib() {
  const wib = new Date(Date.now() + WIB);
  return new Date(Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate()) - WIB);
}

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
  // Terima: pengurus wajib memastikan dana masuk di mutasi rekening + jam di mutasi.
  mutasi_dikonfirmasi: Joi.when('aksi', {
    is: 'terima',
    then: Joi.boolean().valid(true).required(),
    otherwise: Joi.forbidden(),
  }).messages({ '*': 'Centang "Dana sudah masuk di mutasi" sebelum menerima bukti.' }),
  jam_mutasi: Joi.when('aksi', {
    is: 'terima',
    then: Joi.string()
      .pattern(/^([01]\d|2[0-3]):[0-5]\d$/)
      .required(),
    otherwise: Joi.forbidden(),
  }).messages({ '*': 'Isi jam di mutasi (JJ:MM).' }),
});

/**
 * Daftar bukti per status (bawaan Menunggu, terlama dulu) untuk penanda "Bukti menunggu".
 * selesai_hari_ini disaring di sini, bukan di browser, supaya tidak terpotong batas 100 baris.
 * Dengan page → { data, meta } (meta.total = jumlah seluruhnya, dipakai juga untuk lencana).
 * @param {{ status: string, page?: number, limit?: number }} query
 */
export async function daftarBukti({ status, page, limit = 20 }) {
  const hariIni = status === 'selesai_hari_ini';
  const where = hariIni
    ? { status: { in: ['diterima', 'ditolak'] }, diverifikasi_pada: { gte: awalHariIniWib() } }
    : { status };
  const arah = hariIni || status !== 'menunggu' ? 'desc' : 'asc';
  const kolom = hariIni ? 'diverifikasi_pada' : 'dibuat_pada';
  const [baris, total] = await Promise.all([
    prisma.buktiPembayaran.findMany({
      where,
      // id sebagai pemutus seri supaya batas halaman stabil.
      orderBy: [{ [kolom]: arah }, { id: arah }],
      ...(page ? { skip: (page - 1) * limit, take: limit } : { take: 100 }),
      select: {
        ...PILIH_BUKTI,
        transaksi: {
          select: {
            kode: true,
            nama_barang_snap: true,
            anggota: { select: { nama_sesuai_ktp: true, kode_anggota: true } },
          },
        },
      },
    }),
    page ? prisma.buktiPembayaran.count({ where }) : null,
  ]);
  const data = baris.map((b) => ({
    ...keJsonBukti(b),
    transaksi: {
      kode: b.transaksi.kode,
      nama_barang: b.transaksi.nama_barang_snap,
      anggota: b.transaksi.anggota.nama_sesuai_ktp,
      kode_anggota: b.transaksi.anggota.kode_anggota,
    },
  }));
  if (!page) return data;
  return {
    data,
    meta: { page, limit, total, total_halaman: Math.max(1, Math.ceil(total / limit)) },
  };
}

/**
 * Bukti duplikat: gambar yang sama (SHA-256) atau nominal + tanggal + no. referensi yang sama sudah
 * dipakai bukti lain yang masih Menunggu / sudah Diterima. Dipakai saat terima & bukti loket.
 * @param {{ sha256: string, nominal: bigint|number, tanggal: Date, noRef?: string|null, kecualiId?: number }} isi
 * @throws {AppError} 409
 */
export async function cekDuplikat(db, { sha256, nominal, tanggal, noRef, kecualiId }) {
  const sama = await db.buktiPembayaran.findFirst({
    where: {
      ...(kecualiId && { id: { not: kecualiId } }),
      status: { in: ['menunggu', 'diterima'] },
      OR: [
        { berkas: { sha256 } },
        ...(noRef
          ? [{ nominal_transfer: BigInt(nominal), tanggal_transfer: tanggal, no_referensi: noRef }]
          : []),
      ],
    },
    select: { kode: true },
  });
  if (sama) {
    throw AppError.conflict(`Bukti ini sudah pernah dipakai (${sama.kode}). Minta bukti lain.`);
  }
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
 * @param {{ id: number, ip: string }} pelaku pengurus verifikator
 * @param {number} id id bukti
 * @param {{ aksi: 'terima'|'tolak', alasan?: string, mutasi_dikonfirmasi?: true, jam_mutasi?: string }} body
 * @throws {AppError} 404; 409 bukan Menunggu / diproses bersamaan / transaksi bukan Gadai Aktif /
 *   nominal tidak sama tagihan (BR-23) / tagihan berubah sejak diunggah
 */
export async function verifikasiBukti(pelaku, id, body) {
  const b = await prisma.buktiPembayaran.findUnique({
    where: { id },
    select: {
      ...PILIH_BUKTI,
      berkas: { select: { sha256: true } },
      transaksi: {
        select: { ...PILIH_SIMPAN, anggota: { select: { pengguna_id: true } } },
      },
    },
  });
  if (!b) throw AppError.notFound('Bukti tidak ditemukan.');
  if (b.status !== 'menunggu') throw sudahDiproses();

  const t = b.transaksi;
  const pemilik = t.anggota.pengguna_id;
  const verifikator = { diverifikasi_oleh: pelaku.id, diverifikasi_pada: new Date() };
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
      await catatAudit(
        tx,
        pelaku,
        'BuktiPembayaran',
        id,
        'tolak',
        { status: 'menunggu' },
        {
          status: 'ditolak',
          alasan_tolak: body.alasan,
        },
      );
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
  await cekDuplikat(prisma, {
    sha256: b.berkas.sha256,
    nominal: b.nominal_transfer,
    tanggal: b.tanggal_transfer,
    noRef: b.no_referensi,
    kecualiId: id,
  }).catch((err) => {
    throw tolakSaja(err.message);
  });
  // BR-25: dihitung dari tanggal transfer; tidak lebih awal dari jam gadai (CHECK tebus).
  const waktu = new Date(
    Math.max(
      waktuBayar(b.tanggal_transfer.toISOString().slice(0, 10), new Date()),
      t.tanggal_gadai,
    ),
  );

  try {
    const diterima = await prisma.$transaction(async (tx) => {
      await tandai(tx, {
        status: 'diterima',
        mutasi_dikonfirmasi: true,
        jam_mutasi: body.jam_mutasi,
      });
      const hasil =
        b.jenis === 'bunga'
          ? await simpanBayar(tx, t, {
              jumlah_bulan: b.jumlah_bulan,
              waktu,
              metode: 'transfer',
              pelaku,
              buktiId: id,
              bulanDari: b.bulan_dari ?? undefined,
            })
          : await simpanTebus(tx, t, {
              waktu,
              metode: 'transfer',
              pelaku,
              buktiId: id,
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
      await catatAudit(
        tx,
        pelaku,
        'BuktiPembayaran',
        id,
        'verifikasi',
        { status: 'menunggu' },
        {
          status: 'diterima',
          mutasi_dikonfirmasi: true,
          jam_mutasi: body.jam_mutasi,
          kuitansi: hasil.kuitansi,
        },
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
    const hasil = await daftarBukti(req.validated.query);
    res.json(Array.isArray(hasil) ? { data: hasil } : hasil);
  } catch (err) {
    next(err);
  }
}

/** PATCH /api/v1/bukti-bayar/:id */
export async function patchVerifikasi(req, res, next) {
  try {
    const pelaku = { id: req.user.id, ip: req.ip ?? '' };
    res.json({ data: await verifikasiBukti(pelaku, req.validated.params.id, req.body) });
  } catch (err) {
    next(err);
  }
}
