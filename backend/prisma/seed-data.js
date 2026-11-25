/**
 * Data awal: katalog 10 jenis barang & 54 merek (FR-04), parameter gadai (FR-05),
 * dan akun demo. Dipakai oleh prisma/seed.js.
 * Modul: seed · Penanggung jawab: Hafizh
 *
 * Nilai acuan merek = nilai taksiran cadangan per merek (MerekBarang.nilai_acuan),
 * untuk Perhiasan Emas nilainya per gram. Semua akun dan data anggota fiktif (DATA CONTOH).
 */

// TODO(konfirmasi tim): isi `dokumen_wajib` belum ada di daftar barang koperasi, sementara memakai
// usulan ini. `batasUmur` (tahun) diturunkan dari daftar model koperasi: tahun termuda yang masih
// diterima per jenis (Laptop 2019, Smartphone/Kompor/Kipas/Rice Cooker 2021, TV 2018, Motor 2011,
// acuan 2026). Sepeda tanpa daftar model, batas 10 tahun dari tim data science (review PR #21).
// null = tidak dibatasi (Kulkas selalu diterima; Emas tanpa tahun).
const DOKUMEN_ELEKTRONIK = 'Nota pembelian atau kartu garansi';

/** @type {Array<{ nama: string, satuan: 'unit'|'gram', persen: number, dokumen: string, pakaiTahun: boolean, batasUmur: number|null, merek: Array<[string, number]> }>} */
export const JENIS_BARANG = [
  {
    nama: 'Laptop',
    satuan: 'unit',
    persen: 80,
    dokumen: DOKUMEN_ELEKTRONIK,
    pakaiTahun: true,
    batasUmur: 7,
    merek: [
      ['Apple', 12_000_000],
      ['Asus', 5_500_000],
      ['Lenovo', 5_000_000],
      ['HP', 4_500_000],
      ['Acer', 4_000_000],
      ['Axioo', 2_500_000],
    ],
  },
  {
    nama: 'Smartphone',
    satuan: 'unit',
    persen: 80,
    dokumen: DOKUMEN_ELEKTRONIK,
    pakaiTahun: true,
    batasUmur: 5,
    merek: [
      ['iPhone', 9_000_000],
      ['Samsung', 5_000_000],
      ['Xiaomi', 3_000_000],
      ['Oppo', 3_000_000],
      ['Vivo', 2_800_000],
      ['Realme', 2_200_000],
    ],
  },
  {
    // Daftar barang koperasi menulis nama model motor (Vixion, Beat, ...), sedangkan buku gadai dan
    // daftar model memakai merek Honda/Yamaha. Nilai cadangan = nilai merek yang dipakai buku gadai 2026
    // (sama dengan CSV seeder data science, dashboard/data/processed/MerekBarang.csv).
    nama: 'Motor',
    satuan: 'unit',
    persen: 80,
    dokumen: 'STNK dan BPKB asli',
    pakaiTahun: true,
    batasUmur: 15,
    merek: [
      ['Honda', 11_000_000],
      ['Yamaha', 9_000_000],
    ],
  },
  {
    nama: 'Sepeda',
    satuan: 'unit',
    persen: 75,
    dokumen: 'Nota pembelian',
    pakaiTahun: true,
    batasUmur: 10,
    merek: [
      ['Polygon', 3_500_000],
      ['United', 1_800_000],
      ['Pacific', 1_200_000],
      ['Wamcycle', 900_000],
      ['Exotic', 700_000],
    ],
  },
  {
    nama: 'TV',
    satuan: 'unit',
    persen: 70,
    dokumen: DOKUMEN_ELEKTRONIK,
    pakaiTahun: true,
    batasUmur: 8,
    merek: [
      ['Sony', 4_000_000],
      ['Samsung', 3_500_000],
      ['LG', 3_200_000],
      ['Toshiba', 2_200_000],
      ['Sharp', 2_000_000],
      ['Polytron', 1_500_000],
    ],
  },
  {
    nama: 'Kulkas',
    satuan: 'unit',
    persen: 70,
    dokumen: DOKUMEN_ELEKTRONIK,
    pakaiTahun: true,
    batasUmur: null,
    merek: [
      ['Samsung', 3_500_000],
      ['LG', 3_200_000],
      ['Panasonic', 2_800_000],
      ['Sharp', 2_300_000],
      ['Aqua', 1_800_000],
      ['Polytron', 1_500_000],
    ],
  },
  {
    nama: 'Kompor Gas',
    satuan: 'unit',
    persen: 70,
    dokumen: DOKUMEN_ELEKTRONIK,
    pakaiTahun: true,
    batasUmur: 5,
    merek: [
      ['Modena', 1_200_000],
      ['Rinnai', 900_000],
      ['Winn Gas', 600_000],
      ['Quantum', 450_000],
      ['Compos', 350_000],
      ['Miyako', 300_000],
    ],
  },
  {
    nama: 'Kipas Angin / AC',
    satuan: 'unit',
    persen: 70,
    dokumen: DOKUMEN_ELEKTRONIK,
    pakaiTahun: true,
    batasUmur: 5,
    merek: [
      ['Panasonic', 800_000],
      ['Sekai', 600_000],
      ['Cosmos', 450_000],
      ['Nagoya', 400_000],
      ['Maspion', 350_000],
      ['Miyako', 280_000],
    ],
  },
  {
    nama: 'Rice Cooker',
    satuan: 'unit',
    persen: 70,
    dokumen: DOKUMEN_ELEKTRONIK,
    pakaiTahun: true,
    batasUmur: 5,
    merek: [
      ['Philips', 600_000],
      ['Panasonic', 500_000],
      ['Cosmos', 350_000],
      ['Yong Ma', 300_000],
      ['Maspion', 250_000],
      ['Miyako', 220_000],
    ],
  },
  {
    // Nilai per gram; kolom merek berisi jenis perhiasan. Tanpa tahun (pakai_tahun = 0).
    nama: 'Perhiasan Emas',
    satuan: 'gram',
    persen: 85,
    dokumen: 'Surat atau nota pembelian emas',
    pakaiTahun: false,
    batasUmur: null,
    merek: [
      ['Kalung', 1_050_000],
      ['Gelang', 1_020_000],
      ['Cincin', 980_000],
      ['Liontin', 950_000],
      ['Anting', 900_000],
    ],
  },
];

/** Parameter ketentuan gadai (FR-05). Nilai disimpan sebagai teks di kolom `nilai`. */
export const PARAMETER_GADAI = {
  bunga_persen: '2', // BR-02
  masa_gadai_bulan: '4', // BR-02, "8%" = 4 bulan
  ambang_jatuh_tempo_hari: '7', // penanda "Mendekati jatuh tempo" ≤ 7 hari
  batas_lelang_bulan: '4', // BR-04
  batas_kedatangan_hari: '7', // BR-13
  faktor_pinjaman_min: '0.9', // BR-01
  maks_pengajuan_aktif: '3', // BR-13
  faktor_grade_a: '1', // BR-31
  faktor_grade_b: '0.85',
  faktor_grade_c: '0.7',
  hari_tinjau_harga: '90', // BR-30
};

/** Rekening koperasi untuk demo (FR-50): fiktif, jangan diganti nomor rekening asli. */
export const REKENING_KOPERASI = [
  { nama_bank: 'BRI', nomor_rekening: '0123456789', atas_nama: 'KSP Cempaka (CONTOH)' },
  { nama_bank: 'BCA', nomor_rekening: '8800112233', atas_nama: 'KSP Cempaka (CONTOH)' },
];

/**
 * Akun demo (semua fiktif). Kata sandi TIDAK ditulis di sini: diambil dari
 * variabel SEED_DEMO_PASSWORD di .env lokal masing-masing.
 * Tiga anggota dengan status berbeda supaya alur verifikasi, daftar ulang, dan
 * pengajuan bisa dicoba.
 */
export const AKUN_DEMO = [
  { username: 'pengurus01', peran: 'pengurus' },
  { username: 'pengurus02', peran: 'pengurus' },
  { username: 'pemilik01', peran: 'pemilik' },
  {
    username: 'anggota01',
    peran: 'anggota',
    anggota: {
      status: 'aktif',
      nama: 'Budi Santoso (CONTOH)',
      nik: '3519000000000001',
      alamat: 'Jl. Contoh No. 1, Mejayan (DATA CONTOH)',
      telepon: '081200000001',
    },
  },
  {
    username: 'anggota02',
    peran: 'anggota',
    anggota: {
      status: 'menunggu',
      nama: 'Siti Rahayu (CONTOH)',
      nik: '3519000000000002',
      alamat: 'Jl. Contoh No. 2, Mejayan (DATA CONTOH)',
      telepon: '081200000002',
    },
  },
  {
    username: 'anggota03',
    peran: 'anggota',
    anggota: {
      status: 'ditolak',
      nama: 'Agus Wibowo (CONTOH)',
      nik: '3519000000000003',
      alamat: 'Jl. Contoh No. 3, Mejayan (DATA CONTOH)',
      telepon: '081200000003',
      alasanTolak: 'Foto KTP buram (DATA CONTOH)',
    },
  },
];
