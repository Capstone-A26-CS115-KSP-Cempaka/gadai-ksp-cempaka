import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';

/**
 * Logika katalog barang dan estimasi pinjaman (FR-04, FR-07, FR-08, BR-01).
 * Modul: katalog · Penanggung jawab: Hafizh
 *
 * Semua uang dihitung dalam rupiah bulat (BR-16). Persen dan faktor diubah ke bilangan bulat
 * per 10.000 (80% → 8000, 0,9 → 9000) supaya tidak ada galat pecahan
 * (mis. 4.400.000 × 0,9 = 3.960.000,0000000005 yang dibulatkan ke atas jadi 3.960.001).
 */

const SKALA = 10_000;
const keSkala = (pecahan) => Math.round(Number(pecahan) * SKALA);

/**
 * Rumus BR-01 + estimasi bunga per bulan.
 * @param {{ nilaiAcuan: number, jumlah: number, persen: number, bungaPersen: number, faktorMin: number }} p
 *   persen & bungaPersen dalam persen (80 = 80%), faktorMin pecahan (0.9)
 * @returns {{ taksiran: number, pinjaman_maks: number, pinjaman_min: number, estimasi_bunga: number }}
 */
export function hitungEstimasi({ nilaiAcuan, jumlah, persen, bungaPersen, faktorMin }) {
  // jumlah emas boleh 1 desimal: hitung dalam persepuluh gram, lalu bulatkan ke bawah.
  const taksiran = Math.floor((Number(nilaiAcuan) * Math.round(jumlah * 10)) / 10);
  const maks = Math.floor((taksiran * keSkala(persen / 100)) / SKALA);
  const min = Math.ceil((maks * keSkala(faktorMin)) / SKALA);
  const bunga = Math.round((maks * keSkala(bungaPersen / 100)) / SKALA);
  return { taksiran, pinjaman_maks: maks, pinjaman_min: min, estimasi_bunga: bunga };
}

/**
 * Memilih nilai acuan model untuk tahun tertentu.
 * Status "tidak diterima" hanya berlaku untuk tahunnya sendiri (BR-29); tahun kosong tidak
 * mewarisinya, jadi baris tidak diterima dilewati saat mencari tahun terdekat (BR-28).
 * @param {Array<{ tahun: number, nilai_acuan: bigint|number, status_terima: string }>} baris baris aktif satu model
 * @param {number} tahun
 * @returns {{ baris: object, sumber: 'tepat'|'tahun_terdekat' } | null} null bila tidak ada tahun ≤ yang diminta
 */
export function pilihBarisTahun(baris, tahun) {
  const tepat = baris.find((b) => b.tahun === tahun);
  if (tepat) return { baris: tepat, sumber: 'tepat' };
  const terdekat = baris
    .filter((b) => b.tahun < tahun && b.status_terima !== 'tidak_diterima')
    .reduce((a, b) => (!a || b.tahun > a.tahun ? b : a), null);
  return terdekat ? { baris: terdekat, sumber: 'tahun_terdekat' } : null;
}

/**
 * Jenis aktif → merek aktif → model aktif → baris tahun yang boleh diajukan (BR-29),
 * plus ketentuan umum (bunga, masa gadai) untuk kotak "Ketentuan" di formulir.
 * @returns {Promise<{ jenis_barang: object[], ketentuan: { bunga_persen: number, masa_gadai_bulan: number } }>}
 */
export async function daftarJenisBarang() {
  const jenis = await prisma.jenisBarang.findMany({
    where: { aktif: true },
    orderBy: { id: 'asc' },
    select: {
      id: true,
      nama: true,
      kelompok: true,
      satuan: true,
      persen_pinjaman_maks: true,
      dokumen_wajib: true,
      pakai_tahun: true,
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
                where: { aktif: true, varian_id: null, status_terima: { not: 'tidak_diterima' } },
                orderBy: { tahun: 'desc' },
                select: { tahun: true, nilai_acuan: true, status_terima: true },
              },
            },
          },
        },
      },
    },
  });
  const ketentuan = await bacaParameter(['bunga_persen', 'masa_gadai_bulan']);
  // BigInt & Decimal tidak bisa langsung jadi JSON.
  const jenisBarang = JSON.parse(
    JSON.stringify(jenis, (_k, v) => (typeof v === 'bigint' ? Number(v) : v)),
    (k, v) => (k === 'persen_pinjaman_maks' ? Number(v) : v),
  );
  return { jenis_barang: jenisBarang, ketentuan };
}

/**
 * Membaca parameter gadai (FR-05) sebagai angka.
 * @param {string[]} kunci
 * @returns {Promise<Record<string, number>>}
 * @throws {AppError} 500 bila ada parameter yang belum diisi
 */
async function bacaParameter(kunci) {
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
 * Estimasi taksiran dan rentang pinjaman untuk satu barang.
 * @param {{ merek_id: number, model_id?: number, tahun?: number, jumlah: number }} q query yang lolos Joi
 * @returns {Promise<{ nilai_acuan: number, sumber_acuan: string, taksiran: number, pinjaman_maks: number, pinjaman_min: number, estimasi_bunga: number }>}
 */
export async function estimasi({ merek_id, model_id, tahun, jumlah }) {
  const merek = await prisma.merekBarang.findUnique({
    where: { id: merek_id },
    select: {
      nilai_acuan: true,
      aktif: true,
      jenis_barang: { select: { aktif: true, satuan: true, persen_pinjaman_maks: true } },
    },
  });
  if (!merek?.aktif || !merek.jenis_barang.aktif) throw AppError.notFound('Merek tidak ditemukan.');
  if (merek.jenis_barang.satuan === 'unit' && !Number.isInteger(jumlah)) {
    throw AppError.badRequest('Data yang dikirim belum sesuai.', [
      { field: 'jumlah', message: 'Jumlah harus bilangan bulat untuk barang ini.' },
    ]);
  }

  let nilaiAcuan = Number(merek.nilai_acuan);
  let sumber = 'merek'; // model tidak dipilih / belum terdaftar: pakai nilai cadangan merek
  if (model_id) {
    const model = await prisma.modelBarang.findFirst({
      where: { id: model_id, merek_id, aktif: true },
      select: {
        nilai_acuan: {
          where: { aktif: true, varian_id: null },
          select: { tahun: true, nilai_acuan: true, status_terima: true },
        },
      },
    });
    if (!model) throw AppError.notFound('Model tidak ditemukan.');
    if (model.nilai_acuan.length && tahun) {
      const pilihan = pilihBarisTahun(model.nilai_acuan, tahun);
      if (pilihan?.baris.status_terima === 'tidak_diterima') {
        throw ditolakTahun('Barang dengan tahun ini tidak diterima koperasi.'); // BR-29
      }
      if (!pilihan) {
        // TODO(konfirmasi tim): aturan E.1 untuk tahun di luar tabel belum ada; sementara ditolak.
        throw ditolakTahun('Tahun ini belum ada di tabel harga koperasi. Hubungi pengurus.');
      }
      nilaiAcuan = Number(pilihan.baris.nilai_acuan);
      sumber = pilihan.sumber;
    }
  }

  const p = await bacaParameter(['bunga_persen', 'faktor_pinjaman_min']);

  return {
    nilai_acuan: nilaiAcuan,
    sumber_acuan: sumber,
    ...hitungEstimasi({
      nilaiAcuan,
      jumlah,
      persen: merek.jenis_barang.persen_pinjaman_maks,
      bungaPersen: p.bunga_persen,
      faktorMin: p.faktor_pinjaman_min,
    }),
  };
}
