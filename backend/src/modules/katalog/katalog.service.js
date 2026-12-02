import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import * as rumus from '../../utils/hitung.js';

/**
 * Logika katalog barang dan estimasi pinjaman (FR-04, FR-07, FR-08, BR-01).
 * Modul: katalog · Penanggung jawab: Hafizh
 *
 * Semua uang dihitung dalam rupiah bulat (BR-16); rumusnya ada di utils/hitung.js.
 */

/**
 * Rumus BR-01 + estimasi bunga per bulan.
 * @param {{ nilaiAcuan: number, jumlah: number, persen: number, bungaPersen: number, faktorMin: number }} p
 *   persen & bungaPersen dalam persen (80 = 80%), faktorMin pecahan (0.9)
 * @returns {{ taksiran: number, pinjaman_maks: number, pinjaman_min: number, estimasi_bunga: number }}
 */
export function hitungEstimasi({ nilaiAcuan, jumlah, persen, bungaPersen, faktorMin }) {
  const taksiran = rumus.taksiran(nilaiAcuan, jumlah);
  const maks = rumus.pinjamanMaks(taksiran, persen);
  return {
    taksiran,
    pinjaman_maks: maks,
    pinjaman_min: rumus.pinjamanMin(maks, faktorMin),
    estimasi_bunga: rumus.bungaBulanan(maks, bungaPersen),
  };
}

/**
 * Memilih nilai acuan model untuk tahun tertentu.
 * Baris nonaktif (aktif = false) berarti tahun itu tidak diterima (BR-29). Statusnya hanya berlaku
 * untuk tahunnya sendiri; tahun kosong tidak mewarisinya, jadi baris nonaktif dilewati saat
 * mencari tahun terdekat (BR-28).
 * @param {Array<{ tahun: number, nilai_acuan: bigint|number, aktif: boolean }>} baris semua baris tahun satu model
 * @param {number} tahun
 * @returns {{ baris: object, sumber: 'tepat'|'tahun_terdekat' } | null} null bila tidak ada tahun ≤ yang diminta
 */
export function pilihBarisTahun(baris, tahun) {
  const tepat = baris.find((b) => b.tahun === tahun);
  if (tepat) return { baris: tepat, sumber: 'tepat' };
  const terdekat = baris
    .filter((b) => b.tahun < tahun && b.aktif)
    .reduce((a, b) => (!a || b.tahun > a.tahun ? b : a), null);
  return terdekat ? { baris: terdekat, sumber: 'tahun_terdekat' } : null;
}

/** Tahun berjalan menurut WIB (UTC+7). */
const tahunIni = () => new Date(Date.now() + 7 * 60 * 60 * 1000).getUTCFullYear();

/**
 * Tahun yang boleh diajukan untuk satu model, terbaru dulu. Aturannya sama dengan acuanBarang
 * (batas umur, baris nonaktif, tahun terdekat) supaya pilihan di formulir tidak pernah ditolak server.
 * @param {Array<{ tahun: number, aktif: boolean }>} baris semua baris tahun satu model
 * @param {number|null} batasUmur batas umur jenis barang dalam tahun, null bila tidak ada
 * @param {number} [sekarang] tahun berjalan
 * @returns {number[]} kosong bila model tidak bisa digadai
 */
export function tahunDiterima(baris, batasUmur, sekarang = tahunIni()) {
  if (!baris.length) return [];
  const tertua = Math.min(...baris.map((b) => b.tahun));
  const awal = batasUmur ? Math.max(tertua, sekarang - batasUmur) : tertua;
  const hasil = [];
  for (let t = sekarang; t >= awal; t--) {
    if (pilihBarisTahun(baris, t)?.baris.aktif) hasil.push(t);
  }
  return hasil;
}

/**
 * Jenis aktif → merek aktif → model aktif → baris tahun aktif dan tahun yang boleh diajukan (BR-29),
 * plus ketentuan umum (bunga, masa gadai) untuk kotak "Ketentuan" di formulir.
 * Tiap model dan merek tanpa model membawa `kisaran` { pinjaman_min, pinjaman_maks } untuk 1 unit
 * (per gram untuk emas) dari tahun yang diterima, null bila tidak bisa digadai (Cek Barang, FR-51).
 * @returns {Promise<{ jenis_barang: object[], ketentuan: { bunga_persen: number, masa_gadai_bulan: number } }>}
 */
export async function daftarJenisBarang() {
  const jenis = await prisma.jenisBarang.findMany({
    where: { aktif: true },
    orderBy: { id: 'asc' },
    select: {
      id: true,
      nama: true,
      satuan: true,
      persen_pinjaman_maks: true,
      dokumen_wajib: true,
      pakai_tahun: true,
      batas_umur_tahun: true,
      merek: {
        where: { aktif: true },
        orderBy: { nama: 'asc' },
        select: {
          id: true,
          nama: true,
          nilai_acuan: true,
          model: {
            where: { aktif: true },
            orderBy: { nama: 'asc' },
            select: {
              id: true,
              nama: true,
              nilai_acuan: {
                orderBy: { tahun: 'desc' },
                select: { tahun: true, nilai_acuan: true, aktif: true },
              },
            },
          },
        },
      },
    },
  });
  const p = await bacaParameter(['bunga_persen', 'masa_gadai_bulan', 'faktor_pinjaman_min']);
  const ketentuan = { bunga_persen: p.bunga_persen, masa_gadai_bulan: p.masa_gadai_bulan };
  // Baris nonaktif dibaca untuk menghitung tahun_diterima, tetapi tidak dikirim.
  for (const j of jenis) {
    // Kisaran = pinjaman min nilai termurah sampai pinjaman maks nilai termahal (rumus BR-01).
    const kisaran = (nilai) => {
      if (!nilai.length) return null;
      const hitung = (n) =>
        hitungEstimasi({
          nilaiAcuan: n,
          jumlah: 1,
          persen: Number(j.persen_pinjaman_maks),
          bungaPersen: p.bunga_persen,
          faktorMin: p.faktor_pinjaman_min,
        });
      return {
        pinjaman_min: hitung(Math.min(...nilai)).pinjaman_min,
        pinjaman_maks: hitung(Math.max(...nilai)).pinjaman_maks,
      };
    };
    for (const merek of j.merek) {
      if (!merek.model.length)
        merek.kisaran = kisaran(merek.nilai_acuan ? [Number(merek.nilai_acuan)] : []);
    }
    for (const model of j.merek.flatMap((m) => m.model)) {
      model.tahun_diterima = tahunDiterima(model.nilai_acuan, j.batas_umur_tahun);
      model.kisaran = kisaran(
        model.tahun_diterima.map((t) =>
          Number(pilihBarisTahun(model.nilai_acuan, t).baris.nilai_acuan),
        ),
      );
      model.nilai_acuan = model.nilai_acuan
        .filter((b) => b.aktif)
        .map(({ tahun, nilai_acuan }) => ({ tahun, nilai_acuan }));
    }
  }
  // BigInt & Decimal tidak bisa langsung jadi JSON.
  const jenisBarang = JSON.parse(
    JSON.stringify(jenis, (_k, v) => (typeof v === 'bigint' ? Number(v) : v)),
    (k, v) => (k === 'persen_pinjaman_maks' ? Number(v) : v),
  );
  return { jenis_barang: jenisBarang, ketentuan };
}

/**
 * Angka ketentuan umum untuk halaman masuk (publik): bunga, masa gadai, dan persen pinjaman
 * tertinggi dari jenis barang aktif. Mengikuti parameter yang bisa diubah pengurus (FR-05).
 * @returns {Promise<{ bunga_persen: number, masa_gadai_bulan: number, persen_maks_tertinggi: number }>}
 */
export async function ketentuanUmum() {
  const [p, jenis] = await Promise.all([
    bacaParameter([
      'bunga_persen',
      'masa_gadai_bulan',
      'batas_kedatangan_hari',
      'batas_lelang_bulan',
    ]),
    prisma.jenisBarang.aggregate({
      where: { aktif: true },
      _max: { persen_pinjaman_maks: true },
      _count: { _all: true },
    }),
  ]);
  return {
    ...p,
    persen_maks_tertinggi: Number(jenis._max.persen_pinjaman_maks ?? 0),
    jumlah_jenis: jenis._count?._all ?? 0,
  };
}

/**
 * Membaca parameter gadai (FR-05) sebagai angka.
 * @param {string[]} kunci
 * @returns {Promise<Record<string, number>>}
 * @throws {AppError} 500 bila ada parameter yang belum diisi
 */
export async function bacaParameter(kunci) {
  const baris = await prisma.parameterGadai.findMany({
    where: { kunci: { in: kunci } },
    select: { kunci: true, nilai: true },
  });
  const semua = Object.fromEntries(baris.map((r) => [r.kunci, Number(r.nilai)]));
  const p = Object.fromEntries(kunci.map((k) => [k, semua[k]]));
  if (kunci.some((k) => !Number.isFinite(p[k]))) {
    throw new AppError(500, 'KESALAHAN_SERVER', 'Parameter gadai belum diisi. Hubungi pengurus.');
  }
  return p;
}

/**
 * Galat 422 untuk tahun yang tidak bisa diajukan (BR-29). Kode memakai daftar standar tim.
 * @param {string} pesan
 */
const ditolakTahun = (pesan) =>
  new AppError(422, 'VALIDASI_GAGAL', 'Data yang dikirim belum sesuai.', [
    { field: 'tahun', message: pesan },
  ]);

/**
 * Nilai acuan + hitungan BR-01 untuk satu barang, beserta data snapshot yang dipakai
 * pengajuan (BR-16). Dipakai GET /katalog/estimasi dan POST /pengajuan.
 * @param {{ merek_id: number, model_id?: number, tahun?: number, jumlah: number }} q
 * @returns {Promise<{ jenis: { id: number, nama: string, pakai_tahun: boolean }, persen: number,
 *   nama_barang: string, nilai_acuan_model_id: number|null,
 *   nilai_acuan: number, sumber_acuan: string, taksiran: number, pinjaman_maks: number,
 *   pinjaman_min: number, estimasi_bunga: number }>}
 * @throws {AppError} 404 merek/model tidak ada, 400 jumlah tidak bulat atau model belum dipilih,
 *   422 tahun ditolak
 */
export async function acuanBarang({ merek_id, model_id, tahun, jumlah }) {
  const merek = await prisma.merekBarang.findUnique({
    where: { id: merek_id },
    select: {
      nama: true,
      nilai_acuan: true,
      aktif: true,
      _count: { select: { model: { where: { aktif: true } } } },
      jenis_barang: {
        select: {
          id: true,
          nama: true,
          aktif: true,
          satuan: true,
          pakai_tahun: true,
          persen_pinjaman_maks: true,
          batas_umur_tahun: true,
        },
      },
    },
  });
  if (!merek?.aktif || !merek.jenis_barang.aktif) throw AppError.notFound('Merek tidak ditemukan.');
  if (merek.jenis_barang.satuan === 'unit' && !Number.isInteger(jumlah)) {
    throw AppError.badRequest('Data yang dikirim belum sesuai.', [
      { field: 'jumlah', message: 'Jumlah harus bilangan bulat untuk barang ini.' },
    ]);
  }
  // BR-29: barang yang lebih tua dari batas umur jenisnya tidak diterima, termasuk yang memakai nilai merek.
  const batasUmur = merek.jenis_barang.batas_umur_tahun;
  if (tahun && batasUmur && tahun < tahunIni() - batasUmur) {
    throw ditolakTahun(`Barang ini hanya diterima maksimal ${batasUmur} tahun.`);
  }

  // Keputusan tim: barang di luar daftar harga ditolak, jadi model wajib bila merek punya model.
  if (!model_id && merek._count?.model > 0) {
    throw AppError.badRequest('Data yang dikirim belum sesuai.', [
      { field: 'model_id', message: 'Pilih model barang.' },
    ]);
  }

  let nilaiAcuan = Number(merek.nilai_acuan);
  let sumber = 'merek'; // merek tanpa model (mis. emas, sepeda) memakai nilai merek
  let baris = null;
  let model = null;
  if (model_id) {
    model = await prisma.modelBarang.findFirst({
      where: { id: model_id, merek_id, aktif: true },
      select: {
        nama: true,
        nilai_acuan: {
          select: { id: true, tahun: true, nilai_acuan: true, aktif: true },
        },
      },
    });
    if (!model) throw AppError.notFound('Model tidak ditemukan.');
    if (tahun) {
      const pilihan = pilihBarisTahun(model.nilai_acuan, tahun);
      if (pilihan && !pilihan.baris.aktif) {
        throw ditolakTahun('Barang dengan tahun ini tidak diterima koperasi.'); // BR-29
      }
      if (!pilihan) {
        // Keputusan tim: model/tahun di luar daftar harga koperasi ditolak (aturan E.1).
        throw ditolakTahun('Tahun ini belum ada di tabel harga koperasi. Hubungi pengurus.');
      }
      baris = pilihan.baris;
      nilaiAcuan = Number(baris.nilai_acuan);
      sumber = pilihan.sumber;
    }
  }

  const p = await bacaParameter(['bunga_persen', 'faktor_pinjaman_min']);
  const jenis = merek.jenis_barang;
  const persen = Number(jenis.persen_pinjaman_maks);
  // Merek tidak diulang bila nama model sudah diawali merek (mis. "HP 240 G7", "iPhone 13").
  const modelBermerek = model?.nama?.toLowerCase().startsWith(`${merek.nama.toLowerCase()} `);

  return {
    jenis: { id: jenis.id, nama: jenis.nama, pakai_tahun: jenis.pakai_tahun },
    persen,
    nama_barang: [jenis.nama, modelBermerek ? null : merek.nama, model?.nama]
      .filter(Boolean)
      .join(' ')
      .slice(0, 100),
    nilai_acuan_model_id: baris?.id ?? null,
    nilai_acuan: nilaiAcuan,
    sumber_acuan: sumber,
    ...hitungEstimasi({
      nilaiAcuan,
      jumlah,
      persen,
      bungaPersen: p.bunga_persen,
      faktorMin: p.faktor_pinjaman_min,
    }),
  };
}

/**
 * Estimasi taksiran dan rentang pinjaman untuk satu barang (respons publik GET /katalog/estimasi).
 * @param {{ merek_id: number, model_id?: number, tahun?: number, jumlah: number }} q query yang lolos Joi
 * @returns {Promise<{ nilai_acuan: number, sumber_acuan: string, taksiran: number, pinjaman_maks: number, pinjaman_min: number, estimasi_bunga: number }>}
 */
export async function estimasi(q) {
  const a = await acuanBarang(q);
  return {
    nilai_acuan: a.nilai_acuan,
    sumber_acuan: a.sumber_acuan,
    taksiran: a.taksiran,
    pinjaman_maks: a.pinjaman_maks,
    pinjaman_min: a.pinjaman_min,
    estimasi_bunga: a.estimasi_bunga,
  };
}
