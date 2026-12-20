# Analisis Data Gadai KSP Cempaka (folder `dashboard/`)

Folder ini berisi pekerjaan analisis data: membersihkan data historis koperasi, menjawab 5 pertanyaan bisnis, dan menyusun CSV seeder untuk basis data aplikasi.

Dasbor interaktifnya **tidak** ada di folder ini. Hasil analisis diwujudkan sebagai halaman **Analitik Usaha** dan **What-if Simulator** di aplikasi (peran Pemilik), lihat [Fitur dasbor analitik](#fitur-dasbor-analitik-di-aplikasi).

## Isi folder

```
dashboard/
├── notebooks/
│   ├── explaratory-analysis.ipynb   # data wrangling, EDA, dan penyusunan CSV seeder
│   └── explanatory-analysis.ipynb   # jawaban 5 pertanyaan bisnis, analisis lanjutan, kesimpulan
├── data/
│   ├── raw/                         # data mentah koperasi (5 CSV)
│   ├── processed/                   # CSV seeder hasil notebook exploratory (10 CSV)
│   └── kamus_data.md                # penjelasan tabel dan kolom basis data
├── assets/fonts/                    # Space Grotesk dan DM Sans untuk grafik
└── requirements.txt
```

## Alur data

```
data/raw ─► explaratory-analysis.ipynb ─► data/processed ─┬─► npm run db:seed:data-science (basis data aplikasi)
                                                          ├─► ai-service (pelatihan model prediksi tunggakan)
                                                          └─► explanatory-analysis.ipynb (5 pertanyaan bisnis)
```

Data mentah hanya dibaca oleh notebook exploratory. Semua yang lain membaca `data/processed`.

## Data

Data historis adalah **data asli koperasi yang telah melalui tahap fabrikasi** untuk menjaga kerahasiaan anggota dan keuangan koperasi. Periodenya November 2021 sampai 31 Oktober 2026. Penjelasan setiap tabel dan kolom ada di [kamus data](data/kamus_data.md).

**Data mentah (`data/raw`)**

| File | Isi | Baris |
|---|---|---|
| `anggota_mentah.csv` | Data anggota | 371 |
| `gadai_mentah.csv` | Pengajuan, pencairan, penebusan, dan lelang gadai | 7.205 |
| `pembayaran_mentah.csv` | Kuitansi pembayaran bunga bulanan, termasuk yang dibatalkan | 22.082 |
| `daftar_barang_koperasi.csv` | Jenis dan merek barang dengan nilai taksiran dan persentase pinjaman | 58 |
| `daftar_model_koperasi.csv` | Model barang per merek dengan tahun dan nilai acuan | 695 |

**CSV seeder (`data/processed`)**

| File | Baris | File | Baris |
|---|---|---|---|
| `Anggota.csv` | 362 | `PengajuanGadai.csv` | 7.163 |
| `Pengguna.csv` | 3 | `TransaksiGadai.csv` | 6.395 |
| `JenisBarang.csv` | 10 | `PembayaranBunga.csv` | 21.744 |
| `MerekBarang.csv` | 54 | `NilaiAcuanModel.csv` | 695 |
| `ModelBarang.csv` | 152 | `RiwayatNilaiAcuan.csv` | 1.652 |

Nama file sama dengan nama tabel di basis data, jadi seeder backend bisa memuatnya langsung.

## Notebook

| Notebook | Bagian |
|---|---|
| `explaratory-analysis.ipynb` | Menentukan pertanyaan bisnis → Data Wrangling (gathering, assessing, cleaning) → EDA → Menyusun Seeder Database (termasuk validasi seeder) |
| `explanatory-analysis.ipynb` | Visualisasi dan jawaban 5 pertanyaan bisnis → Analisis Lanjutan (RFM, binning, wilayah) → Conclusion & Recommendation |

## Pertanyaan bisnis

| Kode | Fokus | Kegunaan |
|---|---|---|
| BQ-01 | Tunggakan per jenis barang | Memantau tingkat tunggakan dan jenis barang paling berisiko, agar penagihan bisa dimulai lebih awal |
| BQ-02 | Hari tersibuk | Mengetahui hari ramai dan sepi, agar jumlah petugas loket sesuai beban kerja |
| BQ-03 | Tren pendapatan bunga | Memantau naik turunnya pendapatan bunga untuk menetapkan target bulanan yang realistis |
| BQ-04 | 5 jenis barang teratas | Mengetahui barang jaminan yang mengisi ruang simpan, agar penataan dan pengamanan sesuai kondisi |
| BQ-05 | Ditebus vs dilelang | Melihat jenis barang dan kelompok pinjaman yang sering berakhir dilelang, agar persetujuan pengajuan lebih hati-hati |

## Setup environment

Python 3.14 (sama dengan kernel notebook).

```bash
cd dashboard
python -m venv .venv
.venv\Scripts\activate           # macOS / Linux: source .venv/bin/activate
pip install -r requirements.txt
pip install ipykernel            # untuk menjalankan notebook di VS Code atau Jupyter
```

## Cara menjalankan

1. Buka `notebooks/explaratory-analysis.ipynb`, pilih kernel `.venv`, lalu **Run All**. CSV di `data/processed` akan ditulis ulang.
2. Buka `notebooks/explanatory-analysis.ipynb`, lalu **Run All**.

Bila notebook exploratory diubah, jalankan ulang seluruhnya dan pastikan bagian **Validasi seeder** menunjukkan 0 pelanggaran. Setelah itu muat ulang data ke basis data aplikasi:

```bash
cd backend
npm run db:seed:data-science
```

## Dipakai oleh

| Pemakai | Yang dipakai |
|---|---|
| Seeder backend (`npm run db:seed:data-science`) | Semua CSV di `data/processed` |
| Model prediksi tunggakan (`ai-service/`) | `data/processed` untuk pelatihan, `assets/fonts` untuk grafik laporan |
| Dasbor analitik Pemilik (`frontend/`, `backend/`) | Rumus perhitungan dari `explanatory-analysis.ipynb` |

## Fitur dasbor analitik di aplikasi

Hasil analisis notebook diwujudkan sebagai dua halaman di menu **Pemilik**. Angkanya diambil langsung dari basis data, jadi selalu terbaru.

**Analitik Usaha** (`/pemilik/analitik`)

| Fitur | Keterangan |
|---|---|
| Pilihan periode | 3, 6, atau 12 bulan terakhir (bawaan 6), rentang pilihan sendiri, atau satu bulan. Periode tersimpan di alamat halaman sehingga bisa dibagikan |
| Ringkasan angka utama | Menunggak, gadai aktif, pendapatan bunga, dan gadai yang berakhir lelang, lengkap dengan tren naik atau turun |
| Tab Ringkasan | Tunggakan gadai aktif (BQ-01), rata-rata transaksi per hari loket buka (BQ-02), pendapatan bunga per bulan (BQ-03), barang yang tersimpan (BQ-04), gadai selesai: ditebus vs dilelang (BQ-05), dan lama tunggakan |
| Tab Segmen & Wilayah | Kelompok pinjaman (binning), segmen anggota RFM, serta tunggakan dan lelang per kecamatan. Selalu menunjukkan profil per hari ini |
| Pop-up rincian | Klik grafik untuk melihat tabel data di baliknya. Klik salah satu batang untuk menyaring, misalnya satu jenis barang atau satu kecamatan |
| Rekomendasi tindakan | Setiap grafik punya saran langkah yang disusun otomatis dari datanya, misalnya "Ingatkan pemiliknya lebih awal" |
| Pembaruan otomatis | Data diperbarui setiap 60 detik saat melihat bulan berjalan |
| Tooltip dan animasi | Angka persis muncul saat kursor diarahkan ke grafik. Animasi hanya saat grafik pertama tampil dan mati bila pengguna memilih mengurangi gerakan |

**What-if Simulator** (`/pemilik/simulasi`)

| Fitur | Keterangan |
|---|---|
| Skenario tarif bunga | Perkiraan pendapatan bunga bila tarif diubah (0–10%), dengan jumlah pinjaman dianggap tetap |
| Skenario rasio tunggakan | Perkiraan pinjaman menunggak bila rasio tunggakan diubah (0–20%) |
| Aktual vs simulasi | Perbandingan angka sekarang dengan hasil simulasi beserta selisihnya. Asumsi yang dipakai ikut ditampilkan |

Rumus setiap grafik mengikuti `explanatory-analysis.ipynb`. Kodenya ada di `frontend/src/features/pemilik/analitik/` dan `backend/src/modules/analitik/`.

## Penanggung jawab

| Nama | Bagian |
|---|---|
| Patrich Moratti | Kedua notebook (wrangling, EDA, CSV seeder, 5 pertanyaan bisnis, analisis lanjutan, kesimpulan), kamus data, backend dasbor analitik (endpoint dan kontrak API), serta tampilan dasbor: struktur halaman, 9 kartu grafik yang mengikuti grafik notebook (judul, keterangan, sorotan), ringkasan angka utama, pilihan periode, tooltip, animasi, dan pembaruan otomatis |
| Dennis Ardiyansyah | Tampilan dasbor analitik (versi Figma dan pilihan periode), pop-up rincian dan rekomendasi tindakan, serta What-if Simulator |
