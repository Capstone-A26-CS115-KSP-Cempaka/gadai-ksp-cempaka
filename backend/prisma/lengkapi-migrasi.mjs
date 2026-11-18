// Melengkapi migrasi Prisma dengan aturan yang TIDAK bisa ditulis di schema.prisma:
//   1. CHECK constraint (peran, status, rentang nilai, dll. sesuai Kamus Data PRD v2.3)
//   2. Filtered unique index untuk kolom UNIQUE yang boleh NULL
//      (SQL Server hanya mengizinkan satu NULL pada UNIQUE biasa)
//
// Cara pakai (dari folder backend/), SETELAH migrasi init dibuat tapi BELUM diterapkan:
//   npm run prisma:migrate -- --name init --create-only
//   node prisma/lengkapi-migrasi.mjs
//   npx prisma migrate dev
//
// Skrip ini membuat migrasi KEDUA bernama "aturan_tambahan" tepat setelah migrasi terakhir.
// Aman dijalankan ulang: bila migrasi aturan_tambahan sudah ada, skrip berhenti tanpa mengubah apa pun.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dirPrisma = path.dirname(fileURLToPath(import.meta.url));
const dirMigrasi = path.join(dirPrisma, 'migrations');
const NAMA = 'aturan_tambahan';

function berhenti(pesan) {
  console.error(`\n[GAGAL] ${pesan}\n`);
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Daftar aturan (sumber: Kamus Data PRD v2.3, kolom "Kunci / aturan")
// Format: [Tabel, kolom-utama, ekspresi CHECK]. Kolom-utama hanya dipakai untuk pengecekan nama.
// ---------------------------------------------------------------------------
const CHECKS = [
  ['Pengguna', 'peran', `[peran] IN ('anggota', 'pengurus', 'pemilik')`],

  ['Anggota', 'status_akun', `[status_akun] IN ('menunggu', 'aktif', 'ditolak', 'nonaktif')`],
  ['Anggota', 'sumber_data', `[sumber_data] IN ('asli', 'sintetis')`],

  ['Berkas', 'entitas', `[entitas] IN ('ktp', 'foto_barang', 'dokumen_pendukung', 'bukti_transfer')`],
  ['Berkas', 'mime', `[mime] IN ('image/jpeg', 'image/png', 'application/pdf')`],
  ['Berkas', 'ukuran', `[ukuran] > 0 AND [ukuran] <= 2097152`],

  ['JenisBarang', 'satuan', `[satuan] IN ('unit', 'gram')`],
  ['JenisBarang', 'persen_pinjaman_maks', `[persen_pinjaman_maks] > 0 AND [persen_pinjaman_maks] <= 100`],

  ['MerekBarang', 'nilai_acuan', `[nilai_acuan] > 0`],

  ['NilaiAcuanModel', 'tahun', `[tahun] >= 1990 AND [tahun] <= YEAR(GETUTCDATE())`],
  ['NilaiAcuanModel', 'nilai_acuan', `[nilai_acuan] > 0`],
  ['NilaiAcuanModel', 'status_terima', `[status_terima] IN ('diterima', 'perlu_dicek', 'tidak_diterima')`],

  ['RiwayatNilaiAcuan', 'entitas', `[entitas] IN ('merek', 'model_tahun')`],

  ['PengajuanGadai', 'jumlah', `[jumlah] > 0`],
  ['PengajuanGadai', 'deskripsi', `LEN([deskripsi]) >= 10`],
  ['PengajuanGadai', 'sumber_acuan', `[sumber_acuan] IN ('tepat', 'tahun_terdekat', 'di_luar_tabel', 'merek')`],
  ['PengajuanGadai', 'pinjaman_diminta', `[pinjaman_diminta] >= [pinjaman_min] AND [pinjaman_diminta] <= [pinjaman_maks]`],
  ['PengajuanGadai', 'setuju_ketentuan', `[setuju_ketentuan] = 1`],
  ['PengajuanGadai', 'status', `[status] IN ('diajukan', 'diterima', 'ditolak', 'dibatalkan', 'kedaluwarsa', 'selesai')`],
  ['PengajuanGadai', 'tahap_tolak', `[tahap_tolak] IN ('review', 'peninjauan')`],
  ['PengajuanGadai', 'sumber_data', `[sumber_data] IN ('asli', 'sintetis')`],

  ['TransaksiGadai', 'grade_kondisi', `[grade_kondisi] IN ('A', 'B', 'C')`],
  ['TransaksiGadai', 'pinjaman_disetujui', `[pinjaman_disetujui] > 0`],
  ['TransaksiGadai', 'status', `[status] IN ('gadai_aktif', 'ditebus', 'dilelang')`],
  ['TransaksiGadai', 'metode_tebus', `[metode_tebus] IN ('tunai', 'transfer')`],
  ['TransaksiGadai', 'sumber_data', `[sumber_data] IN ('asli', 'sintetis')`],

  ['PembayaranBunga', 'metode', `[metode] IN ('tunai', 'transfer')`],
  ['PembayaranBunga', 'status', `[status] IN ('valid', 'batal')`],

  ['BuktiPembayaran', 'jenis', `[jenis] IN ('bunga', 'tebus')`],
  ['BuktiPembayaran', 'status', `[status] IN ('menunggu', 'diterima', 'ditolak')`],

  ['RekeningKoperasi', 'nomor_rekening', `[nomor_rekening] NOT LIKE '%[^0-9]%' AND LEN([nomor_rekening]) BETWEEN 5 AND 20`],

  ['PrediksiTunggakan', 'probabilitas_menunggak', `[probabilitas_menunggak] >= 0 AND [probabilitas_menunggak] <= 1`],
  ['PrediksiTunggakan', 'label_risiko', `[label_risiko] IN ('tinggi', 'sedang', 'rendah')`],

  ['PercakapanAsisten', 'intent', `[intent] IN ('ketentuan_gadai', 'jenis_barang', 'cara_tebus', 'status_transaksi', 'keluhan', 'di_luar_konteks')`],
  ['PercakapanAsisten', 'status', `[status] IN ('ok', 'fallback', 'galat')`],
  ['PercakapanAsisten', 'sentimen', `[sentimen] IN ('positif', 'negatif')`],

  ['Eskalasi', 'status', `[status] IN ('baru', 'ditindaklanjuti')`],
];

// Kolom UNIQUE yang boleh NULL -> diganti filtered unique index (WHERE kolom IS NOT NULL)
const UNIK_BOLEH_NULL = [
  ['Anggota', 'pengguna_id'],
  ['Anggota', 'kode_anggota'],
  ['Anggota', 'kode_pendaftaran'],
  ['Anggota', 'nik_hmac'],
  ['PembayaranBunga', 'bukti_id'],
];

// ---------------------------------------------------------------------------
// Cari migrasi terakhir
// ---------------------------------------------------------------------------
if (!fs.existsSync(dirMigrasi)) {
  berhenti('Folder prisma/migrations belum ada.\nJalankan dulu: npm run prisma:migrate -- --name init --create-only');
}

const folder = fs
  .readdirSync(dirMigrasi, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

if (folder.some((n) => n.endsWith(`_${NAMA}`))) {
  console.log(`Migrasi "${NAMA}" sudah ada. Tidak ada yang diubah.`);
  process.exit(0);
}

const init = folder.find((n) => /^\d{14}_init$/.test(n));
if (!init) {
  berhenti('Migrasi "init" tidak ditemukan di prisma/migrations.\nJalankan dulu: npm run prisma:migrate -- --name init --create-only');
}

const berkasInit = path.join(dirMigrasi, init, 'migration.sql');
if (!fs.existsSync(berkasInit)) berhenti(`File ${init}/migration.sql tidak ditemukan.`);
const sqlInit = fs.readFileSync(berkasInit, 'utf8');

// ---------------------------------------------------------------------------
// Bantu: ambil blok CREATE TABLE sebuah tabel dari SQL migrasi init
// ---------------------------------------------------------------------------
function blokTabel(tabel) {
  const awal = sqlInit.indexOf(`CREATE TABLE [dbo].[${tabel}]`);
  if (awal < 0) return null;
  const akhir = sqlInit.indexOf('\n);', awal);
  return sqlInit.slice(awal, akhir < 0 ? undefined : akhir + 3);
}

// Pastikan semua tabel dan kolom yang disebut aturan benar-benar ada
for (const [tabel, kolom] of [...CHECKS, ...UNIK_BOLEH_NULL]) {
  const blok = blokTabel(tabel);
  if (!blok) berhenti(`Tabel [${tabel}] tidak ada di migrasi init. Apakah nama model di schema.prisma berubah?`);
  if (!blok.includes(`[${kolom}]`)) berhenti(`Kolom [${kolom}] tidak ada di tabel [${tabel}] pada migrasi init.`);
}

// Cari nama UNIQUE constraint (atau unique index) bawaan Prisma untuk sebuah kolom
function cariUnik(tabel, kolom) {
  const blok = blokTabel(tabel);
  const reKonstrain = new RegExp(`CONSTRAINT \\[([^\\]]+)\\] UNIQUE NONCLUSTERED \\(\\[${kolom}\\]\\)`);
  const m1 = blok.match(reKonstrain);
  if (m1) return { jenis: 'constraint', nama: m1[1] };

  const reIndeks = new RegExp(
    `CREATE UNIQUE NONCLUSTERED INDEX \\[([^\\]]+)\\] ON \\[dbo\\]\\.\\[${tabel}\\]\\(\\[${kolom}\\]\\)`,
  );
  const m2 = sqlInit.match(reIndeks);
  if (m2) return { jenis: 'indeks', nama: m2[1] };

  return null;
}

// ---------------------------------------------------------------------------
// Susun SQL migrasi kedua
// ---------------------------------------------------------------------------
const baris = [];
baris.push('-- Aturan tambahan yang tidak bisa dinyatakan di schema.prisma (dibuat oleh prisma/lengkapi-migrasi.mjs).');
baris.push('-- Sumber: Kamus Data PRD v2.3, kolom "Kunci / aturan".');
baris.push('');
baris.push('BEGIN TRY');
baris.push('');
baris.push('BEGIN TRAN;');
baris.push('');
baris.push('-- 1. CHECK constraint');
for (const [tabel, kolom, ekspresi] of CHECKS) {
  baris.push(`ALTER TABLE [dbo].[${tabel}] ADD CONSTRAINT [CK_${tabel}_${kolom}] CHECK (${ekspresi});`);
}
baris.push('');
baris.push('-- 2. Filtered unique index: UNIQUE yang boleh NULL (nama indeks sama dengan bawaan Prisma)');
for (const [tabel, kolom] of UNIK_BOLEH_NULL) {
  const unik = cariUnik(tabel, kolom);
  if (!unik) {
    berhenti(
      `UNIQUE untuk [${tabel}].[${kolom}] tidak ditemukan di migrasi init.\n` +
        'Pastikan kolom itu memakai @unique di schema.prisma.',
    );
  }
  if (unik.jenis === 'constraint') {
    baris.push(`ALTER TABLE [dbo].[${tabel}] DROP CONSTRAINT [${unik.nama}];`);
  } else {
    baris.push(`DROP INDEX [${unik.nama}] ON [dbo].[${tabel}];`);
  }
  baris.push(
    `CREATE UNIQUE NONCLUSTERED INDEX [${unik.nama}] ON [dbo].[${tabel}]([${kolom}]) WHERE [${kolom}] IS NOT NULL;`,
  );
}
baris.push('');
baris.push('COMMIT TRAN;');
baris.push('');
baris.push('END TRY');
baris.push('BEGIN CATCH');
baris.push('');
baris.push('IF @@TRANCOUNT > 0');
baris.push('BEGIN');
baris.push('    ROLLBACK TRAN;');
baris.push('END;');
baris.push('THROW');
baris.push('');
baris.push('END CATCH');
baris.push('');

// ---------------------------------------------------------------------------
// Tulis folder migrasi kedua (timestamp = 1 detik setelah migrasi terakhir)
// ---------------------------------------------------------------------------
const terakhir = folder.filter((n) => /^\d{14}_/.test(n)).pop();
const t = terakhir.slice(0, 14);
const tanggal = new Date(
  Date.UTC(+t.slice(0, 4), +t.slice(4, 6) - 1, +t.slice(6, 8), +t.slice(8, 10), +t.slice(10, 12), +t.slice(12, 14)) + 1000,
);
const dua = (n) => String(n).padStart(2, '0');
const stempel =
  `${tanggal.getUTCFullYear()}${dua(tanggal.getUTCMonth() + 1)}${dua(tanggal.getUTCDate())}` +
  `${dua(tanggal.getUTCHours())}${dua(tanggal.getUTCMinutes())}${dua(tanggal.getUTCSeconds())}`;

const dirBaru = path.join(dirMigrasi, `${stempel}_${NAMA}`);
fs.mkdirSync(dirBaru);
fs.writeFileSync(path.join(dirBaru, 'migration.sql'), baris.join('\n'), 'utf8');

console.log('\nBerhasil membuat migrasi tambahan:');
console.log(`  prisma/migrations/${stempel}_${NAMA}/migration.sql`);
console.log(`  - ${CHECKS.length} CHECK constraint`);
console.log(`  - ${UNIK_BOLEH_NULL.length} filtered unique index`);
console.log('\nLangkah berikutnya: npx prisma migrate dev\n');
