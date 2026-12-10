import Joi from 'joi';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { bungaBulanan, jatuhTempo, pinjamanDisarankan } from '../../utils/hitung.js';
import { bacaParameter } from '../katalog/katalog.service.js';
import { tanggalWib } from '../pengajuan/pengajuan.peninjauan.js';
import { perbaruiPrediksi } from '../prediksi/prediksi.service.js';
import { tanpaBuktiMenunggu } from './transaksi.service.js';

/**
 * Koreksi data transaksi yang salah input (FR-12). Penanggung jawab: Daniel.
 * Nilai & tanggal (pinjaman, tanggal gadai) hanya selama belum ada pembayaran valid: kuitansi lama
 * memakai bunga lama, jadi pembayaran harus dibatalkan dulu (FR-16). Data barang (deskripsi, lokasi,
 * grade) boleh kapan saja selama Gadai Aktif. Alasan wajib; nilai lama & baru dicatat di jejak audit.
 */

const JAM_WIB = 7 * 3600_000;
const HARI = 86_400_000;
const iso = (d) => d.toISOString().slice(0, 10);
const KOLOM = [
  'pinjaman_disetujui',
  'tanggal_gadai',
  'deskripsi',
  'lokasi_barang',
  'grade_kondisi',
];
const UANG = ['pinjaman_disetujui', 'tanggal_gadai'];

export const koreksiBody = Joi.object({
  pinjaman_disetujui: Joi.number()
    .integer()
    .positive()
    .max(Number.MAX_SAFE_INTEGER)
    .messages({ '*': 'Pinjaman disetujui bilangan bulat > 0.' }),
  tanggal_gadai: Joi.string()
    .pattern(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/)
    .custom((v, h) => {
      // Tanggal harus benar-benar ada: 2026-02-31 tidak boleh bergulir jadi 3 Maret.
      const t = Date.parse(`${v}T00:00:00Z`);
      if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== v) {
        return h.error('date.base');
      }
      return v > iso(tanggalWib(new Date())) ? h.error('any.invalid') : v;
    })
    .messages({
      'string.pattern.base': 'Tanggal gadai harus berformat YYYY-MM-DD.',
      'date.base': 'Tanggal gadai tidak ada di kalender.',
      'any.invalid': 'Tanggal gadai tidak boleh melewati hari ini.',
    }),
  deskripsi: Joi.string().trim().min(10).max(500).messages({ '*': 'Deskripsi 10–500 karakter.' }),
  lokasi_barang: Joi.string()
    .trim()
    .min(1)
    .max(30)
    .messages({ '*': 'Lokasi barang 1–30 karakter.' }),
  grade_kondisi: Joi.string().valid('A', 'B', 'C').messages({ '*': 'Grade kondisi A, B, atau C.' }),
  konfirmasi_di_atas_maks: Joi.boolean().default(false),
  alasan: Joi.string()
    .trim()
    .min(5)
    .max(200)
    .required()
    .messages({ '*': 'Alasan koreksi wajib diisi (5–200 karakter).' }),
})
  .or(...KOLOM)
  .messages({ 'object.missing': 'Pilih minimal satu data yang dikoreksi.' });

const salah = (field, message) =>
  AppError.badRequest('Data yang dikirim belum sesuai.', [{ field, message }]);
const rupiah = (n) => `Rp${n.toLocaleString('id-ID')}`;

/**
 * @param {{ id: number, ip: string }} pelaku pengurus
 * @param {string} kode GD-YYMM-NNNN
 * @param {object} body hasil koreksiBody
 * @throws {AppError} 404; 400 tidak ada yang berubah / melebihi yang diminta / di atas maks tanpa
 *   konfirmasi; 409 bukan Gadai Aktif, sudah ada pembayaran, bukti menunggu, bentrok
 */
export async function koreksiTransaksi(pelaku, kode, body) {
  const t = await prisma.transaksiGadai.findUnique({
    where: { kode },
    select: {
      id: true,
      kode: true,
      status: true,
      tanggal_gadai: true,
      jatuh_tempo: true,
      pinjaman_disetujui: true,
      pinjaman_diminta: true,
      pinjaman_maks_acuan: true,
      bunga_persen: true,
      bunga_per_bulan: true,
      nilai_acuan_snap: true,
      jumlah: true,
      persen_snap: true,
      deskripsi: true,
      lokasi_barang: true,
      grade_kondisi: true,
      faktor_grade_snap: true,
      pengajuan: { select: { diajukan_pada: true, diterima_pada: true } },
    },
  });
  if (!t) throw AppError.notFound('Transaksi tidak ditemukan.');
  if (t.status !== 'gadai_aktif') {
    throw AppError.conflict(`Transaksi berstatus ${t.status}, data tidak bisa dikoreksi.`);
  }

  const lama = {
    pinjaman_disetujui: Number(t.pinjaman_disetujui),
    tanggal_gadai: iso(tanggalWib(t.tanggal_gadai)),
    deskripsi: t.deskripsi,
    lokasi_barang: t.lokasi_barang,
    grade_kondisi: t.grade_kondisi,
  };
  const berubah = KOLOM.filter((k) => body[k] !== undefined && body[k] !== lama[k]);
  if (!berubah.length)
    throw salah(
      KOLOM.find((k) => body[k] !== undefined),
      'Tidak ada data yang berubah.',
    );

  const data = {};
  for (const k of ['deskripsi', 'lokasi_barang']) if (berubah.includes(k)) data[k] = body[k];
  // Grade baru (bila dikoreksi) atau grade tersimpan menentukan faktor; dipakai juga untuk batas maks.
  let faktor = t.faktor_grade_snap == null ? null : Number(t.faktor_grade_snap);
  const disarankan = (f) =>
    pinjamanDisarankan(Number(t.nilai_acuan_snap), Number(t.jumlah), f, Number(t.persen_snap));
  if (berubah.includes('grade_kondisi')) {
    const kunci = `faktor_grade_${body.grade_kondisi.toLowerCase()}`;
    faktor = (await bacaParameter([kunci]))[kunci];
    data.grade_kondisi = body.grade_kondisi;
    data.faktor_grade_snap = faktor;
    data.pinjaman_disarankan = BigInt(disarankan(faktor));
  }
  if (berubah.includes('pinjaman_disetujui')) {
    const p = body.pinjaman_disetujui;
    const diminta = Number(t.pinjaman_diminta);
    // BR-08: batas maks ikut grade, sama dengan peninjauan. Gadai lama tanpa faktor grade → maks acuan.
    const maks = faktor == null ? Number(t.pinjaman_maks_acuan) : disarankan(faktor);
    const grade = body.grade_kondisi ?? t.grade_kondisi;
    // Transaksi gadai langsung lama (FR-06, kini di luar lingkup) dibuat dengan diajukan = diterima
    // pada saat yang sama, dan di sana yang diminta = yang disetujui; koreksinya ikut menggeser pinjaman_diminta.
    const langsung =
      t.pengajuan?.diterima_pada?.getTime() === t.pengajuan?.diajukan_pada?.getTime();
    // CHECK DB: pinjaman_disetujui ≤ pinjaman_diminta (pengajuan online: yang diminta anggota).
    if (p > diminta && !langsung) {
      throw salah(
        'pinjaman_disetujui',
        `Tidak boleh melebihi yang diminta anggota (${rupiah(diminta)}).`,
      );
    }
    if (p > maks && !body.konfirmasi_di_atas_maks) {
      throw salah(
        'konfirmasi_di_atas_maks',
        `Pinjaman melebihi maksimal${faktor == null ? '' : ` grade ${grade}`} ${rupiah(maks)}. Centang konfirmasi untuk melanjutkan.`,
      );
    }
    const bunga = bungaBulanan(p, Number(t.bunga_persen));
    // CHECK DB: bunga_per_bulan > 0.
    if (bunga <= 0) {
      throw salah('pinjaman_disetujui', 'Pinjaman terlalu kecil, bunga per bulan menjadi Rp0.');
    }
    data.pinjaman_disetujui = BigInt(p);
    if (langsung) data.pinjaman_diminta = BigInt(p);
    data.bunga_per_bulan = BigInt(bunga);
  }
  if (berubah.includes('tanggal_gadai')) {
    // Tidak boleh sebelum pengajuannya diterima (gadai baru dibuat setelah barang diperiksa).
    const awal = t.pengajuan?.diterima_pada ?? t.pengajuan?.diajukan_pada;
    if (awal && body.tanggal_gadai < iso(tanggalWib(awal))) {
      throw salah(
        'tanggal_gadai',
        `Tanggal gadai tidak boleh sebelum pengajuan diterima (${iso(tanggalWib(awal))}).`,
      );
    }
    // Jam gadai dipertahankan, hanya tanggal (WIB) yang dikoreksi. Belum ada pembayaran → jatuh tempo +1 bulan.
    const jamWib = (t.tanggal_gadai.getTime() + JAM_WIB) % HARI;
    data.tanggal_gadai = new Date(Date.parse(`${body.tanggal_gadai}T00:00:00Z`) - JAM_WIB + jamWib);
    data.jatuh_tempo = jatuhTempo(tanggalWib(data.tanggal_gadai));
  }

  const uang = berubah.some((k) => UANG.includes(k));
  const hasil = await prisma.$transaction(async (tx) => {
    if (uang) {
      await tanpaBuktiMenunggu(tx, t); // juga mengunci baris gadai
      const bayar = await tx.pembayaranBunga.findFirst({
        where: { transaksi_id: t.id, status: 'valid' },
        orderBy: { bulan_sampai: 'desc' },
        select: { kode_kuitansi: true },
      });
      if (bayar) {
        throw AppError.conflict(
          `Sudah ada pembayaran ${bayar.kode_kuitansi}. Batalkan pembayaran dulu di tab Riwayat sebelum mengoreksi pinjaman atau tanggal gadai.`,
        );
      }
    }
    // Syarat status & jatuh tempo lama di WHERE: bayar/tebus/koreksi bersamaan → hanya satu lolos.
    const { count } = await tx.transaksiGadai.updateMany({
      where: {
        id: t.id,
        status: 'gadai_aktif',
        jatuh_tempo: t.jatuh_tempo,
        pinjaman_disetujui: t.pinjaman_disetujui, // dikoreksi bersamaan → bunga/pokok basi, tolak
      },
      data,
    });
    if (count === 0) {
      throw AppError.conflict('Data transaksi baru saja berubah. Muat ulang lalu coba lagi.');
    }

    const baru = Object.fromEntries(berubah.map((k) => [k, body[k]]));
    if (data.bunga_per_bulan) baru.bunga_per_bulan = Number(data.bunga_per_bulan);
    if (data.jatuh_tempo) baru.jatuh_tempo = iso(data.jatuh_tempo);
    await tx.jejakAudit.create({
      data: {
        entitas: 'TransaksiGadai',
        entitas_id: t.id,
        aksi: 'koreksi',
        nilai_lama: JSON.stringify(Object.fromEntries(berubah.map((k) => [k, lama[k]]))),
        nilai_baru: JSON.stringify({ ...baru, alasan: body.alasan }),
        pelaku_id: pelaku.id,
        ip: pelaku.ip,
      },
    });
    return { kode: t.kode, dikoreksi: berubah, ...baru };
  });
  // FR-19: pinjaman/tanggal gadai mengubah fitur dan periode → prediksi lama dibuang, dihitung ulang.
  if (uang) perbaruiPrediksi(t.id, { hapusBelumDinilai: true });
  return hasil;
}

/** PATCH /api/v1/transaksi/:kode (pengurus, FR-12) */
export async function patchKoreksi(req, res, next) {
  try {
    const pelaku = { id: req.user.id, ip: req.ip ?? '' };
    res.json({ data: await koreksiTransaksi(pelaku, req.validated.params.kode, req.body) });
  } catch (err) {
    next(err);
  }
}
