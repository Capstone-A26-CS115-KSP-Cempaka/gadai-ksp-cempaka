# Kamus Data Gadai KSP Cempaka

Dokumen ini menjelaskan isi basis data aplikasi gadai: tabel apa saja yang ada, tipe datanya, dan aturan yang berlaku. Acuan lengkapnya ada di `backend/prisma/schema.prisma`.

Isi basis data datang dari tiga jalur:

| Jalur | Cara masuk | Label `sumber_data` |
|---|---|---|
| Data historis | `dashboard/data/raw` dibersihkan di `dashboard/notebooks/explaratory-analysis.ipynb`, hasilnya disimpan di `dashboard/data/processed`, lalu dimuat lewat `npm run db:seed:data-science` | `historis` |
| Data sintetis | Dibuat langsung di basis data oleh `npm run db:seed:sintetis` | `sintetis` |
| Data aplikasi | Dicatat anggota dan pengurus saat memakai aplikasi | `asli` |

## Aturan umum

- Basis data memakai **SQL Server**. Setiap tabel punya `id` yang terisi otomatis.
- **Waktu** disimpan dalam UTC dan ditampilkan dalam WIB. Contohnya, pukul 09.00 WIB tersimpan sebagai 02.00.
- **Uang** disimpan dalam rupiah bulat (`BIGINT`), tanpa desimal.
- **Status** disimpan sebagai teks. Basis data hanya menerima nilai yang ada di daftar, jadi salah ketik seperti `Aktif` atau `aktf` langsung ditolak.
- Data induk yang sudah dipakai **tidak bisa dihapus**, cukup dinonaktifkan (`aktif = 0`).
- Kolom `sumber_data` menunjukkan asal sebuah baris: dicatat lewat aplikasi (`asli`), catatan koperasi sebelum aplikasi dipakai (`historis`), atau dibuat seeder pengisi kekosongan (`sintetis`). Penjelasannya ada di bagian [Asal data](#asal-data-sumber_data).

## Asal data (`sumber_data`)

Kolom `sumber_data` ada di tabel **Anggota**, **PengajuanGadai**, dan **TransaksiGadai**. Kolom ini menunjukkan **dari mana sebuah baris berasal**, bukan apakah datanya asli atau tidak.

| Nilai | Arti |
|---|---|
| `asli` | Dicatat langsung lewat aplikasi: pendaftaran anggota, pengajuan gadai, dan peninjauan |
| `historis` | Catatan KSP Cempaka sebelum aplikasi dipakai (November 2021 sampai Oktober 2026), dimuat dari CSV hasil cleaning `dashboard/notebooks/explaratory-analysis.ipynb` lewat `npm run db:seed:data-science` |
| `sintetis` | Data buatan `npm run db:seed:sintetis` untuk menutup kekosongan dari 1 November sampai 10 Desember 2026, diteruskan dari riwayat tiap anggota |

- Data `historis` adalah **data asli koperasi yang telah melalui tahap fabrikasi** untuk menjaga kerahasiaan anggota dan keuangan koperasi. Identitas anggota (nama, alamat, nomor telepon) disamarkan, dan sebagian nilai nominal serta pendapatan difabrikasi.
- `asli` dan `historis` sama-sama data koperasi. Nama `asli` hanya berarti "dicatat lewat aplikasi".
- Nilai bawaan kolom adalah `historis`, sehingga 3 anggota contoh dari `npm run db:seed` juga berlabel `historis`. Aplikasi selalu mengisi `asli` untuk data baru.

**Cara mengenali data sintetis**

| Data | Tandanya |
|---|---|
| Pengajuan dan gadai baru | `sumber_data = 'sintetis'` |
| Pembayaran bunga | Tidak punya kolom `sumber_data`. Pencatatnya (`dicatat_oleh`) adalah akun `data_sintetis` |
| Gadai historis yang ditebus atau dilelang oleh seeder | `sumber_data` tetap `historis`. Penutupannya tercatat di JejakAudit (aksi `tebus` atau `lelang`) oleh akun `data_sintetis` |

**Data sintetis tidak dipakai notebook maupun pelatihan model.** Notebook dashboard membaca `dashboard/data/raw`, sedangkan notebook dan pelatihan model di `ai-service` membaca `dashboard/data/processed`. Data sintetis hanya ada di basis data, jadi hanya terbaca oleh aplikasi dan prediksi harian.

**Riwayat nama.** Dulu data historis berlabel `sintetis`. Label itu diganti menjadi `historis` lewat migrasi `20261211100000_sumber_data_dan_lelang`. Sejak migrasi itu juga, label `sintetis` hanya dipakai untuk data buatan seeder.

## Gambaran tabel

```
Katalog : JenisBarang → MerekBarang → ModelBarang → NilaiAcuanModel (harga per tahun)
Gadai   : Anggota → PengajuanGadai → TransaksiGadai → PembayaranBunga
```

Alurnya: anggota mengajukan gadai, pengurus memeriksa, lalu barang ditinjau di kantor. Bila disetujui, pinjaman dicairkan dan transaksi terbentuk. Setiap bulan anggota membayar bunga, sampai barang **ditebus** atau **dilelang**.

---

## Katalog barang

### JenisBarang
Ada 10 jenis barang yang diterima koperasi beserta ketentuannya.

| Kolom | Tipe | Keterangan |
|---|---|---|
| `nama` | teks, unik | Laptop, Smartphone, Motor, Sepeda, TV, Kulkas, Kompor Gas, Kipas Angin / AC, Rice Cooker, Perhiasan Emas |
| `satuan` | `unit` / `gram` | `gram` hanya untuk emas |
| `persen_pinjaman_maks` | desimal | Batas pinjaman dari taksiran: 80% (Laptop, Smartphone, Motor), 85% (Emas), 75% (Sepeda), 70% (lainnya) |
| `pakai_tahun` | ya/tidak | Emas tidak memakai tahun barang |
| `batas_umur_tahun` | angka, boleh kosong | Umur barang maksimal: Motor 15, Sepeda 10, TV 8, Laptop 7, Smartphone/Kompor/Kipas/Rice Cooker 5 tahun. Kosong (Kulkas, Emas) berarti tanpa batas |
| `dokumen_wajib` | teks | Dokumen yang harus dibawa, misalnya STNK dan BPKB |

### MerekBarang dan ModelBarang
Ada 54 merek dan 152 model, misalnya Laptop → Asus → VivoBook 14. Untuk emas, kolom "merek" berisi jenis perhiasan (Kalung, Gelang, Cincin, Liontin, Anting).

- Nama merek tidak boleh kembar dalam satu jenis barang, dan nama model tidak boleh kembar dalam satu merek.
- `MerekBarang.nilai_acuan` adalah harga cadangan yang dipakai bila modelnya tidak tercatat. Untuk emas, nilai ini adalah harga per gram.

### NilaiAcuanModel
Tabel ini berisi harga satu model untuk satu tahun pembuatan (695 baris). Harga inilah yang dipakai untuk menaksir barang.

| Kolom | Tipe | Keterangan |
|---|---|---|
| `model_id` + `tahun` | unik berpasangan | Tahun antara 1990 dan tahun berjalan |
| `nilai_acuan` | rupiah, > 0 | Harga saat ini |
| `aktif` | ya/tidak | `0` berarti barang tahun itu **tidak diterima** (118 baris) |

### RiwayatNilaiAcuan
Setiap perubahan harga dicatat di sini: nilai lama, nilai baru, alasan, siapa yang mengubah, dan kapan. Data historisnya berisi 1.652 revisi harga tahunan dari 2021 sampai 2025.

---

## Anggota dan akun

### Pengguna
Berisi akun login. Kolom `peran` hanya boleh `anggota`, `pengurus`, atau `pemilik`. Kata sandi disimpan dalam bentuk hash, tidak pernah dalam bentuk aslinya.

| Akun | Dibuat oleh | Keterangan |
|---|---|---|
| Akun contoh pengurus, pemilik, dan anggota | `npm run db:seed` | Untuk mencoba aplikasi |
| Akun pengurus historis | `npm run db:seed:data-science` | Pencatat transaksi pada data historis |
| Akun beberapa anggota historis | `npm run db:seed:data-science` | Username sama dengan kode anggota, misalnya `ag-0145` |
| `data_sintetis` | `npm run db:seed:sintetis` | Pencatat data sintetis. Kata sandinya acak dan tidak dicatat di mana pun, jadi tidak bisa dipakai login |

### Anggota

| Kolom | Tipe | Keterangan |
|---|---|---|
| `kode_anggota` | teks, unik | `AG-0001` untuk data historis, `AG-YYMM-NNNN` (misalnya `AG-2612-0001`) untuk anggota yang mendaftar lewat aplikasi |
| `nama_sesuai_ktp`, `alamat`, `nomor_telepon` | teks | Pada data historis, nilainya sudah disamarkan |
| `status_akun` | status | `menunggu`, `aktif`, `ditolak`, `nonaktif` |
| `pengguna_id` | boleh kosong | Akun login. Anggota historis umumnya belum punya akun |
| `nik_hmac`, `ktp_berkas_id` | boleh kosong | NIK tersandi dan foto KTP. Keduanya terisi untuk anggota yang mendaftar lewat aplikasi |
| `sumber_data` | `asli` / `historis` / `sintetis` | Asal baris (lihat [Asal data](#asal-data-sumber_data)) |

Aturannya:
- Anggota yang `aktif` atau `nonaktif` wajib punya kode anggota.
- Anggota yang `ditolak` wajib punya alasan penolakan.

---

## Gadai

### PengajuanGadai
Berisi permohonan gadai dari anggota. Nilai taksiran **dibekukan saat pengajuan dibuat**, jadi tidak ikut berubah bila harga katalog berubah.

| Kolom | Tipe | Keterangan |
|---|---|---|
| `kode` | teks, unik | `PG-YYMM-NNNN` |
| `anggota_id`, `jenis_barang_id`, `merek_id` | rujukan | Siapa yang mengajukan dan barang apa |
| `nilai_acuan_model_id` | boleh kosong | Harga model yang dipakai. Kosong bila taksiran memakai harga merek |
| `sumber_acuan` | status | Asal harga taksiran: `tepat` (harga model untuk tahun itu), `tahun_terdekat` (harga tahun aktif terdekat sebelumnya), atau `merek` (harga cadangan merek). Nilai `di_luar_tabel` diizinkan tetapi belum dipakai |
| `tahun_barang` | angka, boleh kosong | Kosong untuk emas |
| `jumlah` | desimal, > 0 | Jumlah unit, atau berat dalam gram untuk emas |
| `nama_barang_snap` | teks | Misalnya `Laptop HP 240 G7` |
| `estimasi_taksiran` | rupiah | Harga acuan × jumlah |
| `pinjaman_maks`, `pinjaman_min` | rupiah | Rentang pinjaman yang boleh diminta |
| `pinjaman_diminta` | rupiah | Harus lebih dari 0 dan tidak melebihi pinjaman maksimal |
| `status` | status | `diajukan`, `diterima`, `ditolak`, `dibatalkan`, `kedaluwarsa`, `selesai` |
| `tahap_tolak` | boleh kosong | `review` (ditolak sebelum barang dibawa) atau `peninjauan` (ditolak setelah barang dicek) |
| `diajukan_pada`, `ditinjau_pada` | waktu | Waktu peninjauan tidak boleh lebih awal dari waktu pengajuan |
| `sumber_data` | `asli` / `historis` / `sintetis` | Asal baris (lihat [Asal data](#asal-data-sumber_data)) |

### TransaksiGadai
Berisi gadai yang sudah dicairkan. Satu pengajuan berstatus `selesai` menghasilkan tepat satu transaksi. Data barang dan taksiran disalin dari pengajuannya.

| Kolom | Tipe | Keterangan |
|---|---|---|
| `kode` | teks, unik | `GD-YYMM-NNNN` |
| `pinjaman_disetujui` | rupiah | Pinjaman yang dicairkan. Tidak boleh melebihi pinjaman yang diminta |
| `bunga_persen`, `bunga_per_bulan` | desimal, rupiah | 2% per bulan dari pinjaman disetujui |
| `tanggal_gadai`, `jatuh_tempo` | waktu, tanggal | Jatuh tempo bertambah 1 bulan setiap kali bunga dibayar |
| `lokasi_barang` | teks | Tempat barang disimpan, misalnya `Rak A-03`, `Gudang G-07`, `Brankas B-12` |
| `grade_kondisi` | `A` / `B` / `C`, boleh kosong | Kondisi barang saat ditinjau. Kosong pada data historis |
| `status` | status | `gadai_aktif`, `ditebus`, `dilelang` (sudah masuk lelang, menunggu terjual), `terjual` (barang lelang sudah laku). Di CSV, barang yang sudah laku masih bernilai `dilelang`; seeder mengubahnya jadi `terjual` |
| `tanggal_tebus`, `metode_tebus`, `pokok_tebus`, `bunga_tebus` | boleh kosong | **Wajib lengkap bila ditebus**, wajib kosong bila tidak |
| `tanggal_masuk_lelang` | waktu, boleh kosong | Saat barang dimasukkan ke lelang. **Wajib terisi bila dilelang**. Kosong pada data historis yang terjual |
| `tanggal_lelang`, `hasil_lelang` | boleh kosong | Tanggal terjual dan hasil penjualan. **Wajib terisi bila terjual**, wajib kosong bila belum. Tanggal terjual harus setelah jatuh tempo |
| `sumber_data` | `asli` / `historis` / `sintetis` | Asal baris (lihat [Asal data](#asal-data-sumber_data)) |

### PembayaranBunga
Berisi pembayaran bunga bulanan. Satu pembayaran bisa mencakup beberapa bulan sekaligus.

| Kolom | Tipe | Keterangan |
|---|---|---|
| `kode_kuitansi` | teks, unik | `KW-YYMMDD-NNN` |
| `bulan_dari`, `bulan_sampai` | angka | Bulan bunga ke berapa saja yang dibayar, misalnya bulan ke-3 sampai ke-4 |
| `nominal` | rupiah | Bunga per bulan × jumlah bulan |
| `metode` | status | `tunai` / `transfer` |
| `status` | status | `valid` / `batal`. Hanya pembayaran `valid` yang dihitung sebagai pendapatan. Pembayaran `batal` wajib punya alasan |
| `tanggal_bayar`, `dicatat_pada` | waktu | Kapan anggota membayar dan kapan pembayaran disimpan. Bisa berbeda bila pembayaran transfer dicatat belakangan |
| `dicatat_oleh` | rujukan | Akun yang mencatat. Pembayaran sintetis dicatat akun `data_sintetis` |

### Penebusan
Berisi kuitansi penebusan yang dicatat lewat aplikasi, termasuk yang dibatalkan. Rincian tebus yang berlaku tetap ada di TransaksiGadai (`tanggal_tebus`, `pokok_tebus`, dan seterusnya). Gadai historis dan sintetis yang ditebus hanya tercatat di TransaksiGadai, jadi tabel ini baru terisi saat aplikasi dipakai.

---

## Tabel lain

Tabel berikut tidak memuat data historis.

| Tabel | Isi | Terisi oleh |
|---|---|---|
| ParameterGadai | Ketentuan gadai yang bisa diubah pengurus, misalnya bunga 2%, masa gadai 4 bulan, batas lelang 4 bulan, ambang jatuh tempo 7 hari, dan maksimal 3 pengajuan aktif | `npm run db:seed` |
| RekeningKoperasi | Rekening tujuan transfer | `npm run db:seed`, lalu diubah pengurus |
| Berkas | Foto KTP, foto barang, dokumen pendukung, dan bukti transfer, disimpan terenkripsi (maksimal 2 MB, berformat JPG/PNG/PDF) | Aplikasi |
| BuktiPembayaran | Bukti transfer bunga atau tebus yang menunggu verifikasi pengurus | Aplikasi |
| Notifikasi | Pemberitahuan untuk pengguna | Aplikasi |
| JejakAudit | Catatan perubahan penting, misalnya login, perubahan status, tebus, dan lelang | Aplikasi, serta tebus dan lelang dari `npm run db:seed:sintetis` |
| KunciIdempoten | Penanda agar klik ganda tidak mencatat transaksi dua kali | Aplikasi |
| PrediksiTunggakan | Hasil model risiko tunggakan per gadai aktif (`tinggi` / `sedang` / `rendah`) beserta alasannya | `npm run prediksi:harian` dan jadwal harian pukul 00.30 WIB |
| PercakapanAsisten | Riwayat chat asisten virtual | Aplikasi |
| Eskalasi, PesanEskalasi | Sesi "Pesan Anggota" saat anggota mengobrol langsung dengan pengurus (`menunggu`, `aktif`, `selesai`, `kedaluwarsa`) beserta isi pesannya | Aplikasi |

---

## Rumus yang dipakai sistem

| Hitungan | Rumus |
|---|---|
| Taksiran | Harga acuan × jumlah |
| Pinjaman maksimal | Taksiran × persen jenis barang |
| Pinjaman minimal | 90% × pinjaman maksimal |
| Bunga per bulan | 2% × pinjaman disetujui |
| Jatuh tempo | Tanggal gadai + 1 bulan, lalu bertambah 1 bulan untuk setiap bulan bunga yang dibayar |
| Batas umur | Barang yang lebih tua dari batas umur jenisnya ditolak |

Contoh: laptop dengan taksiran Rp10.300.000 boleh dipinjami maksimal Rp8.240.000 (80% dari taksiran). Bila pinjaman yang disetujui Rp8.200.000, bunganya Rp164.000 per bulan.

---

## Isi data setelah seeding

Urutan menjalankannya: `npm run db:seed`, lalu `npm run db:seed:data-science`, lalu `npm run db:seed:sintetis`.

| Tabel | Setelah data historis | Setelah data sintetis |
|---|---|---|
| Anggota | 365: 362 anggota historis dan 3 anggota contoh | Tetap 365 |
| PengajuanGadai | 7.163: 6.395 selesai, 531 ditolak, 237 dibatalkan | 7.332: ditambah 152 selesai, 14 ditolak, 3 dibatalkan |
| TransaksiGadai | 6.395: 5.376 ditebus, 403 terjual, 616 masih aktif | 6.547: 5.531 ditebus, 415 terjual, 601 masih aktif (152 gadai sintetis, 137 di antaranya masih aktif) |
| PembayaranBunga | 21.744: 21.621 valid, 123 batal | 22.555: ditambah 811 pembayaran valid |
| JejakAudit | 0 | 152: 140 tebus dan 12 lelang atas gadai historis |

- Data historis mencakup **November 2021 sampai Oktober 2026**. Data sintetis mengisi **1 November sampai 10 Desember 2026**.
- Isi data sintetis selalu sama persis kapan pun seeder dijalankan, karena tanggal acuan (11 Desember 2026) dan pola acaknya tetap.
- Beberapa nilai yang tidak tercatat di buku koperasi, misalnya jam transaksi, tahun barang, dan lokasi simpan, diisi saat cleaning berdasarkan pola data.
