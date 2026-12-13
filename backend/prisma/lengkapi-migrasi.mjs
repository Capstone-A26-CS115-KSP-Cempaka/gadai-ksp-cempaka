// Melengkapi migrasi Prisma dengan aturan yang TIDAK bisa ditulis di schema.prisma:
//   1. CHECK constraint: daftar nilai kolom status (pengganti enum), rentang nilai, aturan antarkolom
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
// Daftar aturan (sumber: Kamus Data PRD v2.3 kolom "Kunci / aturan", disesuaikan skema v2)
// Format: [Tabel, nama, ekspresi CHECK] -> constraint CK_<Tabel>_<nama>.
// Semua kolom yang ditulis [kolom] di ekspresi dicek keberadaannya di migrasi init.
// ---------------------------------------------------------------------------
const CHECKS = [
  // 1. Daftar nilai kolom status/kategori (pengganti enum)
  ['Pengguna', 'peran', `[peran] IN ('anggota', 'pengurus', 'pemilik')`],

  ['Anggota', 'status_akun', `[status_akun] IN ('menunggu', 'aktif', 'ditolak', 'nonaktif')`],
  // sumber_data: daftar ini sama dengan migrasi aturan_tambahan yang sudah ada. Nilai 'sintetis'
  // diganti 'historis' (+ 'sintetis' baru untuk seeder) oleh migrasi 20261211100000_sumber_data_dan_lelang
  // (lihat dashboard/data/kamus_data.md).
  ['Anggota', 'sumber_data', `[sumber_data] IN ('asli', 'sintetis')`],

  ['Berkas', 'entitas', `[entitas] IN ('ktp', 'foto_barang', 'dokumen_pendukung', 'bukti_transfer')`],
  ['Berkas', 'mime', `[mime] IN ('image/jpeg', 'image/png', 'application/pdf')`],

  ['JenisBarang', 'satuan', `[satuan] IN ('unit', 'gram')`],

  ['PengajuanGadai', 'sumber_acuan', `[sumber_acuan] IN ('tepat', 'tahun_terdekat', 'di_luar_tabel', 'merek')`],
  ['PengajuanGadai', 'status', `[status] IN ('diajukan', 'diterima', 'ditolak', 'dibatalkan', 'kedaluwarsa', 'selesai')`],
  ['PengajuanGadai', 'tahap_tolak', `[tahap_tolak] IN ('review', 'peninjauan')`],
  ['PengajuanGadai', 'sumber_data', `[sumber_data] IN ('asli', 'sintetis')`],

  ['TransaksiGadai', 'sumber_acuan', `[sumber_acuan] IN ('tepat', 'tahun_terdekat', 'di_luar_tabel', 'merek')`],
  ['TransaksiGadai', 'grade_kondisi', `[grade_kondisi] IN ('A', 'B', 'C')`],
  // status & lelang: diganti migrasi 20261211100000_sumber_data_dan_lelang (tambah 'terjual').
  ['TransaksiGadai', 'status', `[status] IN ('gadai_aktif', 'ditebus', 'dilelang')`],
  ['TransaksiGadai', 'metode_tebus', `[metode_tebus] IN ('tunai', 'transfer')`],
  ['TransaksiGadai', 'sumber_data', `[sumber_data] IN ('asli', 'sintetis')`],

  ['PembayaranBunga', 'metode', `[metode] IN ('tunai', 'transfer')`],
  ['PembayaranBunga', 'status', `[status] IN ('valid', 'batal')`],

  ['BuktiPembayaran', 'jenis', `[jenis] IN ('bunga', 'tebus')`],
  ['BuktiPembayaran', 'status', `[status] IN ('menunggu', 'diterima', 'ditolak')`],

  ['PrediksiTunggakan', 'label_risiko', `[label_risiko] IN ('tinggi', 'sedang', 'rendah')`],

  ['PercakapanAsisten', 'intent', `[intent] IN ('ketentuan_gadai', 'jenis_barang', 'cara_tebus', 'status_transaksi', 'keluhan', 'di_luar_konteks')`],
  ['PercakapanAsisten', 'status', `[status] IN ('ok', 'fallback', 'galat')`],
  ['PercakapanAsisten', 'sentimen', `[sentimen] IN ('positif', 'negatif')`],

  ['Eskalasi', 'status', `[status] IN ('menunggu', 'aktif', 'selesai', 'kedaluwarsa')`],
  ['PesanEskalasi', 'dari', `[dari] IN ('anggota', 'pengurus')`],

  // 2. Rentang nilai
  ['Berkas', 'ukuran', `[ukuran] > 0 AND [ukuran] <= 2097152`],
  ['JenisBarang', 'persen_pinjaman_maks', `[persen_pinjaman_maks] > 0 AND [persen_pinjaman_maks] <= 100`],
  ['JenisBarang', 'batas_umur_tahun', `[batas_umur_tahun] IS NULL OR [batas_umur_tahun] > 0`],
  ['MerekBarang', 'nilai_acuan', `[nilai_acuan] > 0`],
  ['NilaiAcuanModel', 'tahun', `[tahun] >= 1990 AND [tahun] <= YEAR(GETUTCDATE())`],
  ['NilaiAcuanModel', 'nilai_acuan', `[nilai_acuan] > 0`],
  ['RekeningKoperasi', 'nomor_rekening', `[nomor_rekening] NOT LIKE '%[^0-9]%' AND LEN([nomor_rekening]) BETWEEN 5 AND 20`],
  ['PrediksiTunggakan', 'probabilitas_menunggak', `[probabilitas_menunggak] >= 0 AND [probabilitas_menunggak] <= 1`],
  ['PercakapanAsisten', 'keyakinan', `[keyakinan] >= 0 AND [keyakinan] <= 1 AND [latensi_ms] >= 0`],

  // 3. Aturan antarkolom
  ['Anggota', 'kode_anggota', `[status_akun] NOT IN ('aktif', 'nonaktif') OR [kode_anggota] IS NOT NULL`],
  ['Anggota', 'alasan_tolak', `[status_akun] <> 'ditolak' OR [alasan_tolak] IS NOT NULL`],

  // Riwayat harga menunjuk tepat satu: merek atau baris tahun model
  [
    'RiwayatNilaiAcuan',
    'entitas',
    `([merek_id] IS NOT NULL AND [nilai_acuan_model_id] IS NULL) OR ([merek_id] IS NULL AND [nilai_acuan_model_id] IS NOT NULL)`,
  ],
  ['RiwayatNilaiAcuan', 'nilai', `[nilai_lama] > 0 AND [nilai_baru] > 0 AND [nilai_baru] <> [nilai_lama]`],

  ['PengajuanGadai', 'jumlah', `[jumlah] > 0`],
  ['PengajuanGadai', 'deskripsi', `LEN([deskripsi]) >= 10`],
  // Batas minimum (faktor_pinjaman_min) divalidasi aplikasi; data historis ada yang di bawahnya.
  ['PengajuanGadai', 'pinjaman_diminta', `[pinjaman_diminta] > 0 AND [pinjaman_diminta] <= [pinjaman_maks]`],
  ['PengajuanGadai', 'setuju_ketentuan', `[setuju_ketentuan] = 1`],
  ['PengajuanGadai', 'ditinjau_pada', `[ditinjau_pada] IS NULL OR [ditinjau_pada] >= [diajukan_pada]`],

  [
    'TransaksiGadai',
    'pinjaman',
    `[pinjaman_disetujui] > 0 AND [pinjaman_disetujui] <= [pinjaman_diminta] AND [bunga_persen] > 0 AND [bunga_per_bulan] > 0`,
  ],
  [
    'TransaksiGadai',
    'grade',
    `([grade_kondisi] IS NULL AND [faktor_grade_snap] IS NULL) OR ([grade_kondisi] IS NOT NULL AND [faktor_grade_snap] IS NOT NULL)`,
  ],
  ['TransaksiGadai', 'jatuh_tempo', `[jatuh_tempo] > CAST([tanggal_gadai] AS DATE)`],
  [
    'TransaksiGadai',
    'tebus',
    `([status] = 'ditebus' AND [tanggal_tebus] >= [tanggal_gadai] AND [metode_tebus] IS NOT NULL AND [pokok_tebus] IS NOT NULL AND [bunga_tebus] IS NOT NULL)` +
      ` OR ([status] <> 'ditebus' AND [tanggal_tebus] IS NULL AND [metode_tebus] IS NULL AND [pokok_tebus] IS NULL AND [bunga_tebus] IS NULL)`,
  ],
  [
    'TransaksiGadai',
    'lelang',
    `([status] = 'dilelang' AND [tanggal_lelang] > [jatuh_tempo] AND [hasil_lelang] > 0)` +
      ` OR ([status] <> 'dilelang' AND [tanggal_lelang] IS NULL AND [hasil_lelang] IS NULL)`,
  ],

  ['PembayaranBunga', 'bulan', `[bulan_dari] >= 1 AND [bulan_dari] <= [bulan_sampai]`],
  // Entri batal boleh berupa pembalik (nominal negatif atau nol).
  ['PembayaranBunga', 'nominal', `[status] = 'batal' OR [nominal] > 0`],
  ['PembayaranBunga', 'alasan_batal', `[status] <> 'batal' OR [alasan_batal] IS NOT NULL`],

  ['BuktiPembayaran', 'nominal', `[nominal_transfer] > 0 AND [nominal_tagihan_snap] > 0`],
  ['BuktiPembayaran', 'bulan', `[bulan_dari] IS NULL OR ([bulan_dari] >= 1 AND [bulan_dari] <= [bulan_sampai])`],
];

// Kolom UNIQUE yang boleh NULL -> diganti filtered unique index (WHERE kolom IS NOT NULL)
const UNIK_BOLEH_NULL = [
  ['Anggota', 'pengguna_id'],
  ['Anggota', 'kode_anggota'],
  ['Anggota', 'kode_pendaftaran'],
  ['Anggota', 'nik_hmac'],
  ['Anggota', 'ktp_berkas_id'], // anggota historis tidak punya foto KTP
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
const kolomDisebut = [
  ...CHECKS.flatMap(([tabel, , ekspresi]) =>
    [...ekspresi.matchAll(/\[(\w+)\]/g)].map((m) => [tabel, m[1]]),
  ),
  ...UNIK_BOLEH_NULL,
];
for (const [tabel, kolom] of kolomDisebut) {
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
baris.push('-- Sumber: Kamus Data PRD v2.3 kolom "Kunci / aturan", disesuaikan skema v2.');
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
