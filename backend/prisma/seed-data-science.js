/**
 * Mengisi basis data dengan data historis koperasi hasil data science: CSV seeder dari notebook
 * dashboard/notebooks/explaratory-analysis.ipynb (bagian "Menyusun Seeder Database").
 * Modul: seed · Penanggung jawab: tim Data Science
 *
 * Jalankan dari folder backend SETELAH `npm run db:seed` (butuh akun pemilik01 dan jenis barang):
 *   npm run db:seed:data-science                          (sekitar 10–20 detik)
 *   npm run db:seed:data-science -- --akun-anggota=0      (tanpa login anggota contoh; bawaan 5)
 * Saat NODE_ENV=production, tambahkan --ya setelah memeriksa basis data tujuan.
 *
 * - CSV memakai kunci alami (kode, nama, username), jadi id dicari di basis data saat dimuat.
 * - Waktu di CSV dalam WIB dengan offset (+07:00) dan disimpan sebagai UTC, sama seperti aplikasi.
 * - Hanya menambah yang belum ada; data yang sudah ada tidak ditimpa, jadi aman dijalankan ulang.
 * - Folder CSV bawaan ../dashboard/data/processed, bisa diganti lewat SEED_DATA_DIR.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import bcrypt from 'bcrypt';
import { parse } from 'csv-parse/sync';
import { prisma } from '../src/lib/prisma.js';

const DIR_BAWAAN = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../dashboard/data/processed',
);
const PEMILIK = 'pemilik01';
// Login contoh untuk anggota historis dengan transaksi terbanyak; --akun-anggota=0 untuk mematikan.
const AKUN_ANGGOTA_BAWAAN = 5;
// Insert memakai nilai langsung (bukan parameter, yang dibatasi 2.100 per query di SQL Server):
// 500 baris per VALUES (batas SQL Server 1.000) dan 4 query berjalan bersamaan.
const BARIS_PER_QUERY = 500;
const PARALEL = 4;

/** Kolom setiap CSV: kontrak antara notebook dan skrip ini (urutan sesuai file). */
export const KOLOM = {
  Pengguna: ['username', 'peran'],
  JenisBarang: [
    'nama',
    'satuan',
    'persen_pinjaman_maks',
    'pakai_tahun',
    'batas_umur_tahun',
    'aktif',
  ],
  MerekBarang: ['jenis_barang', 'nama', 'nilai_acuan', 'aktif'],
  ModelBarang: ['jenis_barang', 'merek', 'nama', 'aktif'],
  NilaiAcuanModel: ['jenis_barang', 'merek', 'model', 'tahun', 'nilai_acuan', 'aktif'],
  RiwayatNilaiAcuan: [
    'entitas',
    'jenis_barang',
    'merek',
    'model',
    'tahun',
    'nilai_lama',
    'nilai_baru',
    'alasan',
    'diubah_oleh',
    'diubah_pada',
  ],
  Anggota: [
    'kode_anggota',
    'nama_sesuai_ktp',
    'alamat',
    'nomor_telepon',
    'status_akun',
    'sumber_data',
    'dibuat_pada',
  ],
  PengajuanGadai: [
    'kode',
    'kode_anggota',
    'jenis_barang',
    'merek',
    'model',
    'tahun_barang',
    'jumlah',
    'deskripsi',
    'nama_barang_snap',
    'nilai_acuan_snap',
    'persen_snap',
    'sumber_acuan',
    'estimasi_taksiran',
    'pinjaman_maks',
    'pinjaman_min',
    'pinjaman_diminta',
    'estimasi_bunga',
    'setuju_ketentuan',
    'status',
    'diajukan_pada',
    'ditinjau_oleh',
    'ditinjau_pada',
    'sumber_data',
  ],
  TransaksiGadai: [
    'kode',
    'kode_pengajuan',
    'kode_anggota',
    'jenis_barang',
    'merek',
    'jumlah',
    'deskripsi',
    'nama_barang_snap',
    'nilai_acuan_snap',
    'persen_snap',
    'sumber_acuan',
    'estimasi_taksiran',
    'pinjaman_maks_acuan',
    'pinjaman_diminta',
    'pinjaman_disetujui',
    'bunga_persen',
    'bunga_per_bulan',
    'tanggal_gadai',
    'jatuh_tempo',
    'lokasi_barang',
    'status',
    'tanggal_tebus',
    'metode_tebus',
    'pokok_tebus',
    'bunga_tebus',
    'tanggal_lelang',
    'hasil_lelang',
    'dibuat_oleh',
    'sumber_data',
  ],
  PembayaranBunga: [
    'kode_kuitansi',
    'kode_gadai',
    'tanggal_bayar',
    'bulan_dari',
    'bulan_sampai',
    'nominal',
    'metode',
    'status',
    'alasan_batal',
    'dicatat_oleh',
  ],
};

// ---------------------------------------------------------------------------
// Konversi teks CSV -> nilai Prisma (sel kosong = null)
// ---------------------------------------------------------------------------
export const teks = (v) => (v === '' || v == null ? null : v);
export const bulat = (v) => (teks(v) == null ? null : Number.parseInt(v, 10));
export const besar = (v) => (teks(v) == null ? null : BigInt(v));
export const desimal = (v) => teks(v); // Prisma menerima Decimal sebagai teks, tanpa galat pecahan
export const benar = (v) => v === 'true';

/** "2021-11-01T09:02:00+07:00" -> Date (UTC 02:02). @throws {Error} bila format salah */
export function waktu(v) {
  if (teks(v) == null) return null;
  if (!/[+-]\d{2}:\d{2}$/.test(v)) throw new Error(`Waktu tanpa offset zona: ${v}`);
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new Error(`Waktu tidak valid: ${v}`);
  return d;
}

/** "2023-09-01" -> Date untuk kolom @db.Date. @throws {Error} bila format salah */
export function tanggal(v) {
  if (teks(v) == null) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error(`Tanggal tidak valid: ${v}`);
  return new Date(`${v}T00:00:00Z`);
}

/**
 * Nilai JS -> literal T-SQL untuk INSERT. Teks di-escape (' menjadi '') dan ditulis N'...';
 * waktu ditulis UTC dalam format ISO yang tidak ambigu untuk kolom datetime2/date.
 * @throws {Error} bila angka tidak valid
 */
export function literal(v) {
  if (v == null) return 'NULL';
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) throw new Error('Waktu tidak valid.');
    return `'${v.toISOString().slice(0, 23).replace('T', ' ')}'`;
  }
  if (typeof v === 'bigint') return v.toString();
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) throw new Error(`Angka tidak valid: ${v}`);
    return String(v);
  }
  if (typeof v === 'boolean') return v ? '1' : '0';
  return `N'${String(v).replaceAll("'", "''")}'`;
}

/** Satu pernyataan INSERT multi-baris; semua baris harus punya kolom yang sama. */
export function sqlInsert(tabel, baris) {
  const kolom = Object.keys(baris[0]);
  const nilai = baris.map((b) => `(${kolom.map((k) => literal(b[k])).join(', ')})`);
  return `INSERT INTO [dbo].[${tabel}] (${kolom.map((k) => `[${k}]`).join(', ')}) VALUES ${nilai.join(', ')};`;
}

/** Host dan nama basis data dari DATABASE_URL, tanpa kredensial. */
export function infoDatabase(url = '') {
  const host = url.match(/sqlserver:\/\/([^;]+)/)?.[1] ?? '?';
  const nama = url.match(/database=([^;]+)/i)?.[1] ?? '?';
  return `${host} / ${nama}`;
}

/**
 * Membaca satu CSV seeder dan memastikan kolomnya sesuai kontrak.
 * @returns {Record<string, string>[]}
 */
export function bacaCsv(dir, nama) {
  const file = path.join(dir, `${nama}.csv`);
  if (!fs.existsSync(file)) {
    throw new Error(
      `File ${file} tidak ditemukan. Jalankan notebook seeder atau isi SEED_DATA_DIR.`,
    );
  }
  const isi = fs.readFileSync(file, 'utf8');
  const baris = parse(isi, { columns: true, skip_empty_lines: true, bom: true });
  const kepala = parse(isi, { to_line: 1, bom: true })[0] ?? [];
  if (kepala.join(',') !== KOLOM[nama].join(',')) {
    throw new Error(
      `Kolom ${nama}.csv tidak sesuai kontrak.\n  ada : ${kepala}\n  harus: ${KOLOM[nama]}`,
    );
  }
  return baris;
}

const k = (...bagian) => bagian.join('|');
const detik = (mulai) => `${((Date.now() - mulai) / 1000).toFixed(1)} dtk`;

/** Sisipkan baris per batch; mengembalikan jumlah baris. */
async function sisipkan(tabel, data) {
  if (!data.length) return 0;
  const potongan = [];
  for (let i = 0; i < data.length; i += BARIS_PER_QUERY)
    potongan.push(data.slice(i, i + BARIS_PER_QUERY));
  for (let i = 0; i < potongan.length; i += PARALEL) {
    await Promise.all(
      potongan.slice(i, i + PARALEL).map((b) => prisma.$executeRawUnsafe(sqlInsert(tabel, b))),
    );
  }
  return data.length;
}

/** Peta kunci -> id dari basis data. */
async function peta(tabel, select, kunci) {
  const baris = await prisma[tabel].findMany({ select: { id: true, ...select } });
  return new Map(baris.map((b) => [kunci(b), b.id]));
}

/** Ambil id dari peta; galat jelas bila rujukan tidak ada. */
function cari(map, kunci, apa) {
  const id = map.get(kunci);
  if (id == null) throw new Error(`${apa} "${kunci}" tidak ditemukan di basis data.`);
  return id;
}

// ---------------------------------------------------------------------------
// Pemuatan per tabel
// ---------------------------------------------------------------------------
async function muatPengguna(csv, passwordHash) {
  const ada = new Set(
    (await prisma.pengguna.findMany({ select: { username: true } })).map((p) => p.username),
  );
  const baru = csv
    .filter((r) => !ada.has(r.username))
    .map((r) => ({ username: r.username, password_hash: passwordHash, peran: r.peran }));
  return sisipkan('Pengguna', baru);
}

async function cekJenisBarang(csv) {
  const jenis = await prisma.jenisBarang.findMany();
  const perNama = new Map(jenis.map((j) => [j.nama, j]));
  const beda = [];
  for (const r of csv) {
    const j = perNama.get(r.nama);
    if (!j) throw new Error(`Jenis barang "${r.nama}" belum ada. Jalankan dulu: npm run db:seed`);
    if (
      j.satuan !== r.satuan ||
      Number(j.persen_pinjaman_maks) !== Number(r.persen_pinjaman_maks) ||
      (j.batas_umur_tahun ?? null) !== bulat(r.batas_umur_tahun)
    ) {
      beda.push(r.nama);
    }
  }
  return { idJenis: new Map(jenis.map((j) => [j.nama, j.id])), beda };
}

async function muatKatalog(csv, idJenis, tahap) {
  let idMerek = await peta('merekBarang', { jenis_barang_id: true, nama: true }, (b) =>
    k(b.jenis_barang_id, b.nama),
  );
  const merekBaru = csv.MerekBarang.filter(
    (r) => !idMerek.has(k(cari(idJenis, r.jenis_barang, 'Jenis'), r.nama)),
  ).map((r) => ({
    jenis_barang_id: idJenis.get(r.jenis_barang),
    nama: r.nama,
    nilai_acuan: besar(r.nilai_acuan),
    aktif: benar(r.aktif),
  }));
  await tahap('merek', () => sisipkan('MerekBarang', merekBaru));
  idMerek = await peta('merekBarang', { jenis_barang_id: true, nama: true }, (b) =>
    k(b.jenis_barang_id, b.nama),
  );
  const merekId = (jenis, merek) =>
    cari(idMerek, k(cari(idJenis, jenis, 'Jenis'), merek), `Merek ${jenis}`);

  let idModel = await peta('modelBarang', { merek_id: true, nama: true }, (b) =>
    k(b.merek_id, b.nama),
  );
  const modelBaru = csv.ModelBarang.filter(
    (r) => !idModel.has(k(merekId(r.jenis_barang, r.merek), r.nama)),
  ).map((r) => ({
    merek_id: merekId(r.jenis_barang, r.merek),
    nama: r.nama,
    aktif: benar(r.aktif),
  }));
  await tahap('model', () => sisipkan('ModelBarang', modelBaru));
  idModel = await peta('modelBarang', { merek_id: true, nama: true }, (b) => k(b.merek_id, b.nama));
  const modelId = (jenis, merek, model) =>
    cari(idModel, k(merekId(jenis, merek), model), `Model ${jenis} ${merek}`);

  let idNilai = await peta('nilaiAcuanModel', { model_id: true, tahun: true }, (b) =>
    k(b.model_id, b.tahun),
  );
  const nilaiBaru = csv.NilaiAcuanModel.filter(
    (r) => !idNilai.has(k(modelId(r.jenis_barang, r.merek, r.model), bulat(r.tahun))),
  ).map((r) => ({
    model_id: modelId(r.jenis_barang, r.merek, r.model),
    tahun: bulat(r.tahun),
    nilai_acuan: besar(r.nilai_acuan),
    aktif: benar(r.aktif),
  }));
  await tahap('nilai acuan', () => sisipkan('NilaiAcuanModel', nilaiBaru));
  idNilai = await peta('nilaiAcuanModel', { model_id: true, tahun: true }, (b) =>
    k(b.model_id, b.tahun),
  );
  const nilaiId = (jenis, merek, model, tahun) =>
    cari(
      idNilai,
      k(modelId(jenis, merek, model), bulat(tahun)),
      `Nilai acuan ${jenis} ${merek} ${model} ${tahun}`,
    );

  return {
    merekId,
    nilaiId,
  };
}

async function muatRiwayat(csv, merekId, nilaiId, idPengguna) {
  const kunciRiwayat = (merek, nilai, pada, baru) =>
    k(merek ?? '', nilai ?? '', pada.toISOString(), baru);
  const ada = new Set(
    (
      await prisma.riwayatNilaiAcuan.findMany({
        select: { merek_id: true, nilai_acuan_model_id: true, diubah_pada: true, nilai_baru: true },
      })
    ).map((r) => kunciRiwayat(r.merek_id, r.nilai_acuan_model_id, r.diubah_pada, r.nilai_baru)),
  );
  const baru = [];
  for (const r of csv) {
    const merek = r.entitas === 'merek' ? merekId(r.jenis_barang, r.merek) : null;
    const nilai =
      r.entitas === 'model_tahun' ? nilaiId(r.jenis_barang, r.merek, r.model, r.tahun) : null;
    const pada = waktu(r.diubah_pada);
    if (ada.has(kunciRiwayat(merek, nilai, pada, besar(r.nilai_baru)))) continue;
    baru.push({
      merek_id: merek,
      nilai_acuan_model_id: nilai,
      nilai_lama: besar(r.nilai_lama),
      nilai_baru: besar(r.nilai_baru),
      alasan: r.alasan,
      diubah_oleh: cari(idPengguna, r.diubah_oleh, 'Pengguna'),
      diubah_pada: pada,
    });
  }
  return sisipkan('RiwayatNilaiAcuan', baru);
}

async function muatAnggota(csv) {
  const ada = await peta('anggota', { kode_anggota: true }, (b) => b.kode_anggota);
  const baru = csv
    .filter((r) => !ada.has(r.kode_anggota))
    .map((r) => ({
      kode_anggota: r.kode_anggota,
      nama_sesuai_ktp: r.nama_sesuai_ktp,
      alamat: r.alamat,
      nomor_telepon: r.nomor_telepon,
      status_akun: r.status_akun,
      sumber_data: r.sumber_data,
      dibuat_pada: waktu(r.dibuat_pada),
    }));
  return sisipkan('Anggota', baru);
}

async function muatPengajuan(csv, ctx) {
  const ada = await peta('pengajuanGadai', { kode: true }, (b) => b.kode);
  const baru = csv
    .filter((r) => !ada.has(r.kode))
    .map((r) => ({
      kode: r.kode,
      anggota_id: cari(ctx.idAnggota, r.kode_anggota, 'Anggota'),
      jenis_barang_id: cari(ctx.idJenis, r.jenis_barang, 'Jenis'),
      merek_id: ctx.merekId(r.jenis_barang, r.merek),
      nilai_acuan_model_id: teks(r.model)
        ? ctx.nilaiId(r.jenis_barang, r.merek, r.model, r.tahun_barang)
        : null,
      tahun_barang: bulat(r.tahun_barang),
      jumlah: desimal(r.jumlah),
      deskripsi: r.deskripsi,
      nama_barang_snap: r.nama_barang_snap,
      nilai_acuan_snap: besar(r.nilai_acuan_snap),
      persen_snap: desimal(r.persen_snap),
      sumber_acuan: r.sumber_acuan,
      estimasi_taksiran: besar(r.estimasi_taksiran),
      pinjaman_maks: besar(r.pinjaman_maks),
      pinjaman_min: besar(r.pinjaman_min),
      pinjaman_diminta: besar(r.pinjaman_diminta),
      estimasi_bunga: besar(r.estimasi_bunga),
      setuju_ketentuan: benar(r.setuju_ketentuan),
      status: r.status,
      diajukan_pada: waktu(r.diajukan_pada),
      ditinjau_oleh: teks(r.ditinjau_oleh)
        ? cari(ctx.idPengguna, r.ditinjau_oleh, 'Pengguna')
        : null,
      ditinjau_pada: waktu(r.ditinjau_pada),
      sumber_data: r.sumber_data,
    }));
  return sisipkan('PengajuanGadai', baru);
}

async function muatTransaksi(csv, ctx) {
  const ada = await peta('transaksiGadai', { kode: true }, (b) => b.kode);
  const idPengajuan = await peta('pengajuanGadai', { kode: true }, (b) => b.kode);
  const baru = csv
    .filter((r) => !ada.has(r.kode))
    .map((r) => ({
      kode: r.kode,
      pengajuan_id: cari(idPengajuan, r.kode_pengajuan, 'Pengajuan'),
      anggota_id: cari(ctx.idAnggota, r.kode_anggota, 'Anggota'),
      jenis_barang_id: cari(ctx.idJenis, r.jenis_barang, 'Jenis'),
      merek_id: ctx.merekId(r.jenis_barang, r.merek),
      jumlah: desimal(r.jumlah),
      deskripsi: r.deskripsi,
      nama_barang_snap: r.nama_barang_snap,
      nilai_acuan_snap: besar(r.nilai_acuan_snap),
      persen_snap: desimal(r.persen_snap),
      sumber_acuan: r.sumber_acuan,
      estimasi_taksiran: besar(r.estimasi_taksiran),
      pinjaman_maks_acuan: besar(r.pinjaman_maks_acuan),
      pinjaman_diminta: besar(r.pinjaman_diminta),
      pinjaman_disetujui: besar(r.pinjaman_disetujui),
      bunga_persen: desimal(r.bunga_persen),
      bunga_per_bulan: besar(r.bunga_per_bulan),
      tanggal_gadai: waktu(r.tanggal_gadai),
      jatuh_tempo: tanggal(r.jatuh_tempo),
      lokasi_barang: r.lokasi_barang,
      // CSV memakai 'dilelang' untuk barang yang sudah laku; di aplikasi namanya 'terjual'
      // (migrasi 20261211100000_sumber_data_dan_lelang). 'dilelang' = masih menunggu terjual.
      status: r.status === 'dilelang' ? 'terjual' : r.status,
      tanggal_tebus: waktu(r.tanggal_tebus),
      metode_tebus: teks(r.metode_tebus),
      pokok_tebus: besar(r.pokok_tebus),
      bunga_tebus: besar(r.bunga_tebus),
      tanggal_lelang: waktu(r.tanggal_lelang),
      hasil_lelang: besar(r.hasil_lelang),
      dibuat_oleh: cari(ctx.idPengguna, r.dibuat_oleh, 'Pengguna'),
      sumber_data: r.sumber_data,
    }));
  return sisipkan('TransaksiGadai', baru);
}

async function muatPembayaran(csv, ctx) {
  const ada = await peta('pembayaranBunga', { kode_kuitansi: true }, (b) => b.kode_kuitansi);
  const idTransaksi = await peta('transaksiGadai', { kode: true }, (b) => b.kode);
  const baru = csv
    .filter((r) => !ada.has(r.kode_kuitansi))
    .map((r) => ({
      transaksi_id: cari(idTransaksi, r.kode_gadai, 'Transaksi'),
      kode_kuitansi: r.kode_kuitansi,
      tanggal_bayar: waktu(r.tanggal_bayar),
      bulan_dari: bulat(r.bulan_dari),
      bulan_sampai: bulat(r.bulan_sampai),
      nominal: besar(r.nominal),
      metode: r.metode,
      status: r.status,
      alasan_batal: teks(r.alasan_batal),
      dicatat_oleh: cari(ctx.idPengguna, r.dicatat_oleh, 'Pengguna'),
      // Tercatat pada tanggal bayar: urutan riwayat kuitansi benar dan tidak bisa dibatalkan lagi.
      dicatat_pada: waktu(r.tanggal_bayar),
    }));
  return sisipkan('PembayaranBunga', baru);
}

/**
 * Login untuk anggota historis dengan transaksi terbanyak (username = kode anggota huruf kecil).
 * Anggota historis dikenali lewat kode di CSV, karena anggota demo juga berlabel historis (nilai bawaan kolom).
 * Target dihitung total, jadi menjalankan ulang dengan angka sama tidak menambah akun.
 */
async function buatAkunAnggota(target, passwordHash, kodeHistoris) {
  const historis = { kode_anggota: { in: kodeHistoris } };
  const sudah = await prisma.anggota.count({ where: { ...historis, pengguna_id: { not: null } } });
  const kurang = target - sudah;
  if (kurang <= 0) return [];
  const calon = await prisma.anggota.findMany({
    where: { ...historis, status_akun: 'aktif', pengguna_id: null },
    orderBy: { transaksi: { _count: 'desc' } },
    take: kurang,
    select: { id: true, kode_anggota: true },
  });
  const dibuat = [];
  for (const a of calon) {
    const username = a.kode_anggota.toLowerCase();
    await prisma.$transaction(async (tx) => {
      const { id } = await tx.pengguna.create({
        data: { username, password_hash: passwordHash, peran: 'anggota' },
      });
      await tx.anggota.update({ where: { id: a.id }, data: { pengguna_id: id } });
    });
    dibuat.push(username);
  }
  return dibuat;
}

/**
 * Ringkasan isi basis data untuk data historis, dibandingkan dengan CSV. Anggota dihitung lewat
 * kode di CSV (anggota demo juga berlabel historis); pengajuan dari aplikasi berlabel asli, jadi tidak ikut.
 */
async function ringkasan(csv, kodeHistoris) {
  const historis = { sumber_data: 'historis' };
  const [anggota, pengajuan, transaksi, pembayaran, pinjaman, nominal] = await Promise.all([
    prisma.anggota.count({ where: { kode_anggota: { in: kodeHistoris } } }),
    prisma.pengajuanGadai.count({ where: historis }),
    prisma.transaksiGadai.count({ where: historis }),
    prisma.pembayaranBunga.count({ where: { transaksi: historis } }),
    prisma.transaksiGadai.aggregate({ where: historis, _sum: { pinjaman_disetujui: true } }),
    prisma.pembayaranBunga.aggregate({ where: { transaksi: historis }, _sum: { nominal: true } }),
  ]);
  const jumlah = (rows, kolom) => rows.reduce((s, r) => s + BigInt(r[kolom]), 0n);
  return [
    ['anggota', anggota, csv.Anggota.length],
    ['pengajuan', pengajuan, csv.PengajuanGadai.length],
    ['transaksi', transaksi, csv.TransaksiGadai.length],
    ['pembayaran', pembayaran, csv.PembayaranBunga.length],
    [
      'total pinjaman',
      pinjaman._sum.pinjaman_disetujui ?? 0n,
      jumlah(csv.TransaksiGadai, 'pinjaman_disetujui'),
    ],
    ['total nominal bayar', nominal._sum.nominal ?? 0n, jumlah(csv.PembayaranBunga, 'nominal')],
  ];
}

export async function main(argv = []) {
  const dir = process.env.SEED_DATA_DIR ? path.resolve(process.env.SEED_DATA_DIR) : DIR_BAWAAN;
  console.log(`Sumber CSV : ${dir}`);
  console.log(`Tujuan     : ${infoDatabase(process.env.DATABASE_URL)}`);
  // Pengaman hanya untuk produksi; di pengembangan langsung dimuat.
  if (process.env.NODE_ENV === 'production' && !argv.includes('--ya')) {
    throw new Error(
      'NODE_ENV=production: periksa tujuan di atas, lalu jalankan ulang dengan --ya.',
    );
  }
  const opsiAkun = argv.find((a) => a.startsWith('--akun-anggota='));
  const targetAkun = opsiAkun ? Number(opsiAkun.split('=')[1]) : AKUN_ANGGOTA_BAWAAN;
  if (!Number.isInteger(targetAkun) || targetAkun < 0)
    throw new Error('--akun-anggota harus bilangan bulat ≥ 0.');

  const password = process.env.SEED_DEMO_PASSWORD;
  if (!password || password.length < 8) {
    throw new Error('Isi SEED_DEMO_PASSWORD (minimal 8 karakter) di file .env sebelum seed.');
  }

  const csv = Object.fromEntries(Object.keys(KOLOM).map((nama) => [nama, bacaCsv(dir, nama)]));
  if (!(await prisma.pengguna.findUnique({ where: { username: PEMILIK } }))) {
    throw new Error(`Akun ${PEMILIK} belum ada. Jalankan dulu: npm run db:seed`);
  }

  console.log('');
  const awal = Date.now();
  const tambah = {};
  /** Menjalankan satu tahap dan mencetak jumlah baris baru serta lamanya. */
  const tahap = async (nama, fn) => {
    const mulai = Date.now();
    const hasil = await fn();
    const jumlah = typeof hasil === 'number' ? hasil : hasil.jumlah;
    tambah[nama] = jumlah;
    console.log(`  ${nama.padEnd(11)} ${String(jumlah).padStart(6)} baris baru  (${detik(mulai)})`);
    return hasil;
  };

  const passwordHash = await bcrypt.hash(password, 10);
  await tahap('pengguna', () => muatPengguna(csv.Pengguna, passwordHash));
  const idPengguna = await peta('pengguna', { username: true }, (b) => b.username);

  const { idJenis, beda } = await cekJenisBarang(csv.JenisBarang);
  if (beda.length)
    console.warn(
      `  Peringatan: aturan jenis barang di basis data berbeda dengan CSV: ${beda.join(', ')}`,
    );

  const katalog = await muatKatalog(csv, idJenis, tahap);
  await tahap('riwayat', () =>
    muatRiwayat(csv.RiwayatNilaiAcuan, katalog.merekId, katalog.nilaiId, idPengguna),
  );
  await tahap('anggota', () => muatAnggota(csv.Anggota));

  const ctx = {
    idJenis,
    idPengguna,
    merekId: katalog.merekId,
    nilaiId: katalog.nilaiId,
    idAnggota: await peta('anggota', { kode_anggota: true }, (b) => b.kode_anggota),
  };
  await tahap('pengajuan', () => muatPengajuan(csv.PengajuanGadai, ctx));
  await tahap('transaksi', () => muatTransaksi(csv.TransaksiGadai, ctx));
  await tahap('pembayaran', () => muatPembayaran(csv.PembayaranBunga, ctx));
  const kodeHistoris = csv.Anggota.map((r) => r.kode_anggota);
  const akun = await buatAkunAnggota(targetAkun, passwordHash, kodeHistoris);

  if (akun.length)
    console.log(`Akun anggota baru (kata sandi = SEED_DEMO_PASSWORD): ${akun.join(', ')}`);
  // LEBIH wajar bila aplikasi sudah mencatat data baru (mis. pembayaran untuk transaksi historis).
  console.log('\nData historis di basis data dibanding CSV:');
  let kurang = false;
  for (const [nama, db, file] of await ringkasan(csv, kodeHistoris)) {
    const status =
      BigInt(db) === BigInt(file) ? 'OK    ' : BigInt(db) > BigInt(file) ? 'LEBIH ' : 'KURANG';
    kurang ||= status === 'KURANG';
    console.log(
      `  ${status} ${nama.padEnd(20)} ${db.toLocaleString('id-ID')} (CSV ${file.toLocaleString('id-ID')})`,
    );
  }
  if (kurang)
    throw new Error('Sebagian data CSV belum masuk ke basis data. Periksa pesan di atas.');
  console.log(`\nSeed data science selesai dalam ${detik(awal)}.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main(process.argv.slice(2));
  } catch (err) {
    console.error(`\n${err.message}`);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
