import crypto from 'node:crypto';
import Joi from 'joi';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { awalanKode, kodeBerikutnya } from '../../utils/kodeDokumen.js';
import { bungaBulanan, jatuhTempo, pinjamanDisarankan } from '../../utils/hitung.js';
import { bacaParameter } from '../katalog/katalog.service.js';
import { kirimNotifikasi } from '../notifikasi/notifikasi.service.js';
import { tulisAudit } from '../jejak-audit/jejak-audit.catat.js';
import { perbaruiPrediksi } from '../prediksi/prediksi.service.js';
import { tandaiKedaluwarsa } from './pengajuan.kedaluwarsa.js';

/**
 * Peninjauan barang di kantor lalu pembuatan transaksi gadai (FR-36, BR-02, BR-03, BR-08, BR-11).
 * Penanggung jawab: Daniel.
 */

const simpanSaja = (skema) =>
  Joi.when('aksi', { is: 'simpan', then: skema, otherwise: Joi.forbidden() });

export const peninjauanBody = Joi.object({
  aksi: Joi.string()
    .valid('simpan', 'tolak')
    .required()
    .messages({ '*': 'Pilih simpan atau tolak.' }),
  pinjaman_disetujui: simpanSaja(Joi.number().integer().positive().required()).messages({
    '*': 'Isi pinjaman disetujui (bilangan bulat > 0).',
  }),
  lokasi_barang: simpanSaja(Joi.string().trim().min(1).max(30).required()).messages({
    '*': 'Lokasi barang wajib diisi, maksimal 30 karakter.',
  }),
  grade_kondisi: simpanSaja(Joi.string().valid('A', 'B', 'C').default('A')).messages({
    '*': 'Grade kondisi A, B, atau C.',
  }),
  konfirmasi_di_atas_maks: simpanSaja(Joi.boolean().default(false)),
  alasan: Joi.when('aksi', {
    is: 'tolak',
    then: Joi.string().trim().min(5).max(200).required(),
    otherwise: Joi.forbidden(),
  }).messages({ '*': 'Alasan penolakan wajib diisi (5–200 karakter).' }),
});

// Tanpa 0/O/1/I agar tidak tertukar saat dibacakan.
const ALFANUM = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const kodeVerifikasi = () =>
  Array.from(crypto.randomBytes(6), (b) => ALFANUM[b % ALFANUM.length]).join('');

/** Tanggal kalender WIB sebagai Date tengah malam UTC (untuk kolom DATE). */
export const tanggalWib = (waktu) => {
  const wib = new Date(waktu.getTime() + 7 * 3600_000);
  return new Date(Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate()));
};
const iso = (d) => d.toISOString().slice(0, 10);
const berubah = () => AppError.conflict('Status pengajuan sudah berubah. Muat ulang halaman.');

/**
 * Simpan → pengajuan Selesai + transaksi GD Gadai Aktif dalam satu transaksi basis data;
 * Tolak → Ditolak tahap peninjauan. Hanya untuk pengajuan berstatus Diterima.
 * @throws {AppError} 404, 409 status bukan Diterima, 400 di atas maks tanpa konfirmasi (BR-08)
 */
export async function tinjauPengajuan(penggunaId, kode, body, ip = '') {
  // Lewat batas kedatangan → Kedaluwarsa dulu, lalu ditolak 409 di bawah.
  await tandaiKedaluwarsa({ kode });
  const p = await prisma.pengajuanGadai.findUnique({ where: { kode } });
  if (!p) throw AppError.notFound('Pengajuan tidak ditemukan.');
  if (p.status !== 'diterima') {
    throw AppError.conflict(`Pengajuan berstatus ${p.status}, tidak bisa ditinjau.`);
  }
  const sekarang = new Date();
  const peninjau = { ditinjau_oleh: penggunaId, ditinjau_pada: sekarang };

  if (body.aksi === 'tolak') {
    const { count } = await prisma.pengajuanGadai.updateMany({
      where: { kode, status: 'diterima' },
      data: {
        status: 'ditolak',
        alasan_tolak: body.alasan,
        tahap_tolak: 'peninjauan',
        ...peninjau,
      },
    });
    if (count === 0) throw berubah();
    await tulisAudit({
      pelakuId: penggunaId,
      ip,
      entitas: 'PengajuanGadai',
      entitasId: p.id,
      aksi: 'peninjauan_tolak',
      lama: { status: 'diterima' },
      baru: { status: 'ditolak', alasan: body.alasan },
    });
    await kirimNotifikasi('pengajuan_ditolak', kode);
    return { pengajuan: { kode, status: 'ditolak' }, transaksi: null };
  }

  // CHECK DB transaksi: pinjaman_disetujui ≤ pinjaman_diminta. Dibalas 400 yang jelas, bukan 500.
  const diminta = Number(p.pinjaman_diminta);
  if (body.pinjaman_disetujui > diminta) {
    throw AppError.badRequest('Data yang dikirim belum sesuai.', [
      {
        field: 'pinjaman_disetujui',
        message: `Pinjaman disetujui tidak boleh melebihi yang diminta anggota (Rp${diminta.toLocaleString('id-ID')}).`,
      },
    ]);
  }
  const h = await siapkanPeninjauan(p, body);
  let t;
  try {
    t = await prisma.$transaction((tx) =>
      simpanPeninjauan(tx, p, body, h, { penggunaId, ip, sekarang }),
    );
  } catch (err) {
    throw bentrokGd(err);
  }
  await kirimNotifikasi('gadai_aktif', t.kode);
  perbaruiPrediksi(t.id); // FR-19, tidak ditunggu
  return ringkasanPeninjauan(p, body, h, t, sekarang);
}

/** Nomor GD rebutan (P2002) → 409; galat lain diteruskan. */
export const bentrokGd = (err) =>
  err.code === 'P2002' ? AppError.conflict('Nomor transaksi bentrok, silakan coba lagi.') : err;

/**
 * Hitungan peninjauan sebelum disimpan (BR-02, BR-08, BR-31): bunga, grade, pinjaman disarankan.
 * @throws {AppError} 400 pinjaman di atas maks tanpa konfirmasi
 */
export async function siapkanPeninjauan(p, body) {
  const pinjaman = body.pinjaman_disetujui;
  const kunciGrade = `faktor_grade_${body.grade_kondisi.toLowerCase()}`;
  const param = await bacaParameter(['bunga_persen', kunciGrade]);
  const faktor = param[kunciGrade];
  // BR-08: batas maks ikut grade kondisi (acuan × jumlah × faktor grade × % jenis), sama dengan saran.
  const maks = pinjamanDisarankan(
    Number(p.nilai_acuan_snap),
    Number(p.jumlah),
    faktor,
    Number(p.persen_snap),
  );
  const diAtasMaks = pinjaman > maks;
  if (diAtasMaks && !body.konfirmasi_di_atas_maks) {
    throw AppError.badRequest('Data yang dikirim belum sesuai.', [
      {
        field: 'konfirmasi_di_atas_maks',
        message: `Pinjaman melebihi maksimal grade ${body.grade_kondisi} Rp${maks.toLocaleString('id-ID')}. Centang konfirmasi untuk melanjutkan.`,
      },
    ]);
  }
  // CHECK DB: bunga_per_bulan > 0, jadi pinjaman yang bunganya Rp0 ditolak di sini, bukan 500.
  if (bungaBulanan(pinjaman, param.bunga_persen) <= 0) {
    throw AppError.badRequest('Data yang dikirim belum sesuai.', [
      {
        field: 'pinjaman_disetujui',
        message: 'Pinjaman terlalu kecil, bunga per bulan menjadi Rp0.',
      },
    ]);
  }
  return {
    pinjaman,
    maks,
    diAtasMaks,
    faktor,
    bungaPersen: param.bunga_persen,
    bunga: bungaBulanan(pinjaman, param.bunga_persen),
    disarankan: maks,
  };
}

/**
 * Pengajuan Diterima → Selesai + transaksi GD Gadai Aktif, di dalam transaksi basis data `tx`.
 * @param {object} h hasil siapkanPeninjauan
 * @returns {Promise<{ id: number, kode: string, kode_verifikasi: string }>}
 */
export async function simpanPeninjauan(tx, p, body, h, { penggunaId, ip, sekarang }) {
  // Syarat status di WHERE: dua pengurus menekan Simpan bersamaan → hanya satu yang lolos.
  const { count } = await tx.pengajuanGadai.updateMany({
    where: { kode: p.kode, status: 'diterima' },
    data: { status: 'selesai', ditinjau_oleh: penggunaId, ditinjau_pada: sekarang },
  });
  if (count === 0) throw berubah();

  const awalan = awalanKode('GD', sekarang);
  const terakhir = await tx.transaksiGadai.findFirst({
    where: { kode: { startsWith: awalan } },
    orderBy: { kode: 'desc' },
    select: { kode: true },
  });
  const baru = await tx.transaksiGadai.create({
    data: {
      kode: kodeBerikutnya(awalan, terakhir?.kode ?? null),
      pengajuan_id: p.id,
      anggota_id: p.anggota_id,
      jenis_barang_id: p.jenis_barang_id,
      merek_id: p.merek_id,
      jumlah: p.jumlah,
      deskripsi: p.deskripsi,
      nama_barang_snap: p.nama_barang_snap,
      nilai_acuan_snap: p.nilai_acuan_snap,
      persen_snap: p.persen_snap,
      sumber_acuan: p.sumber_acuan,
      estimasi_taksiran: p.estimasi_taksiran,
      pinjaman_maks_acuan: p.pinjaman_maks,
      pinjaman_diminta: p.pinjaman_diminta,
      grade_kondisi: body.grade_kondisi,
      faktor_grade_snap: h.faktor,
      pinjaman_disarankan: BigInt(h.disarankan),
      pinjaman_disetujui: BigInt(h.pinjaman),
      bunga_persen: h.bungaPersen,
      bunga_per_bulan: BigInt(h.bunga),
      tanggal_gadai: sekarang,
      jatuh_tempo: jatuhTempo(tanggalWib(sekarang)),
      lokasi_barang: body.lokasi_barang,
      status: 'gadai_aktif',
      kode_verifikasi: kodeVerifikasi(),
      dibuat_oleh: penggunaId,
      sumber_data: 'asli',
    },
    select: { id: true, kode: true, kode_verifikasi: true },
  });
  // FR-31: peninjauan yang membuat transaksi selalu dicatat.
  await tulisAudit(
    {
      pelakuId: penggunaId,
      ip,
      entitas: 'TransaksiGadai',
      entitasId: baru.id,
      aksi: 'tambah',
      lama: { pengajuan: p.kode, status: 'diterima' },
      baru: {
        kode: baru.kode,
        grade_kondisi: body.grade_kondisi,
        pinjaman_disetujui: h.pinjaman,
        lokasi_barang: body.lokasi_barang,
      },
    },
    tx,
  );
  if (h.diAtasMaks) {
    // BR-08: pinjaman di atas maks wajib tercatat di jejak audit.
    await tx.jejakAudit.create({
      data: {
        entitas: 'TransaksiGadai',
        entitas_id: baru.id,
        aksi: 'pinjaman_di_atas_maks',
        nilai_lama: JSON.stringify({ pinjaman_maks: h.maks, grade_kondisi: body.grade_kondisi }),
        nilai_baru: JSON.stringify({ pinjaman_disetujui: h.pinjaman }),
        pelaku_id: penggunaId,
        ip,
      },
    });
  }
  return baru;
}

/** Ringkasan siap cetak setelah transaksi GD dibuat. */
export function ringkasanPeninjauan(p, body, h, t, sekarang) {
  const tanggal = tanggalWib(sekarang);
  return {
    pengajuan: { kode: p.kode, status: 'selesai' },
    transaksi: {
      kode: t.kode,
      status: 'gadai_aktif',
      kode_verifikasi: t.kode_verifikasi,
      nama_barang: p.nama_barang_snap,
      lokasi_barang: body.lokasi_barang,
      grade_kondisi: body.grade_kondisi,
      pinjaman_disarankan: h.disarankan,
      pinjaman_disetujui: h.pinjaman,
      di_atas_maks: h.diAtasMaks,
      bunga_persen: h.bungaPersen,
      bunga_per_bulan: h.bunga,
      tanggal_gadai: iso(tanggal),
      jatuh_tempo: iso(jatuhTempo(tanggal)),
    },
  };
}

/** POST /api/v1/pengajuan/:kode/peninjauan */
export async function postPeninjauan(req, res, next) {
  try {
    const hasil = await tinjauPengajuan(req.user.id, req.validated.params.kode, req.body, req.ip);
    res.status(hasil.transaksi ? 201 : 200).json(hasil);
  } catch (err) {
    next(err);
  }
}
