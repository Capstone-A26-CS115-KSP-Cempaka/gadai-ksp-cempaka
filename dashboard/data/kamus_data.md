# Kamus Data Gadai KSP Cempaka

Dokumen ini menjelaskan isi basis data aplikasi gadai: tabel apa saja yang ada, tipe datanya, dan aturan yang berlaku. Data hasil cleaning di `explaratory-analysis.ipynb` dimuat ke tabel-tabel ini. Acuan lengkapnya ada di `backend/prisma/schema.prisma`.

## Aturan umum

- Basis data memakai **SQL Server**. Setiap tabel punya `id` yang terisi otomatis.
- **Waktu** disimpan dalam UTC dan ditampilkan dalam WIB. Contohnya, pukul 09.00 WIB tersimpan sebagai 02.00.
- **Uang** disimpan dalam rupiah bulat (`BIGINT`), tanpa desimal.
- **Status** disimpan sebagai teks. Basis data hanya menerima nilai yang ada di daftar, jadi salah ketik seperti `Aktif` atau `aktf` langsung ditolak.
- Data induk yang sudah dipakai **tidak bisa dihapus**, cukup dinonaktifkan (`aktif = 0`).
- Kolom `sumber_data` membedakan data dari aplikasi (`asli`) dan data historis (`sintetis`).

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
Setiap perubahan harga dicatat di sini: nilai lama, nilai baru, alasan, siapa yang mengubah, dan kapan. Data historisnya berisi 1.652 revisi harga tahunan dari 2022 sampai 2026.

---

## Anggota dan akun

### Pengguna
Berisi akun login. Kolom `peran` hanya boleh `anggota`, `pengurus`, atau `pemilik`. Kata sandi disimpan dalam bentuk hash, tidak pernah dalam bentuk aslinya.

### Anggota

| Kolom | Tipe | Keterangan |
|---|---|---|
| `kode_anggota` | teks, unik | `AG-0001` untuk data historis, `AG-2611-0001` untuk anggota yang mendaftar lewat aplikasi |
| `nama_sesuai_ktp`, `alamat`, `nomor_telepon` | teks | Pada data historis, nilainya sudah disamarkan |
| `status_akun` | status | `menunggu`, `aktif`, `ditolak`, `nonaktif` |
| `pengguna_id` | boleh kosong | Akun login. Anggota historis umumnya belum punya akun |
| `nik_hmac`, `ktp_berkas_id` | boleh kosong | NIK tersandi dan foto KTP. Keduanya terisi untuk anggota yang mendaftar lewat aplikasi |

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
| `tahun_barang` | angka, boleh kosong | Kosong untuk emas |
| `jumlah` | desimal, > 0 | Jumlah unit, atau berat dalam gram untuk emas |
| `nama_barang_snap` | teks | Misalnya `Laptop HP 240 G7` |
| `estimasi_taksiran` | rupiah | Harga acuan × jumlah |
| `pinjaman_maks`, `pinjaman_min` | rupiah | Rentang pinjaman yang boleh diminta |
| `pinjaman_diminta` | rupiah | Harus lebih dari 0 dan tidak melebihi pinjaman maksimal |
| `status` | status | `diajukan`, `diterima`, `ditolak`, `dibatalkan`, `kedaluwarsa`, `selesai` |
| `tahap_tolak` | boleh kosong | `review` (ditolak sebelum barang dibawa) atau `peninjauan` (ditolak setelah barang dicek) |
| `diajukan_pada`, `ditinjau_pada` | waktu | Waktu peninjauan tidak boleh lebih awal dari waktu pengajuan |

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
| `status` | status | `gadai_aktif`, `ditebus`, `dilelang` |
| `tanggal_tebus`, `metode_tebus`, `pokok_tebus`, `bunga_tebus` | boleh kosong | **Wajib lengkap bila ditebus**, wajib kosong bila tidak |
| `tanggal_lelang`, `hasil_lelang` | boleh kosong | **Wajib terisi bila dilelang**. Tanggal lelang harus setelah jatuh tempo |

### PembayaranBunga
Berisi pembayaran bunga bulanan. Satu pembayaran bisa mencakup beberapa bulan sekaligus.

| Kolom | Tipe | Keterangan |
|---|---|---|
| `kode_kuitansi` | teks, unik | `KW-YYMMDD-NNN` |
| `bulan_dari`, `bulan_sampai` | angka | Bulan bunga ke berapa saja yang dibayar, misalnya bulan ke-3 sampai ke-4 |
| `nominal` | rupiah | Bunga per bulan × jumlah bulan |
| `metode` | status | `tunai` / `transfer` |
| `status` | status | `valid` / `batal`. Hanya pembayaran `valid` yang dihitung sebagai pendapatan. Pembayaran `batal` wajib punya alasan |

---

## Tabel lain

Tabel berikut tidak memuat data historis. ParameterGadai diisi oleh `npm run db:seed`, sedangkan tabel lainnya terisi saat aplikasi dipakai.

| Tabel | Isi |
|---|---|
| ParameterGadai | Ketentuan gadai yang bisa diubah pengurus, misalnya bunga 2%, batas lelang 4 bulan, dan maksimal 3 pengajuan aktif |
| Berkas | Foto KTP, foto barang, dan bukti transfer, disimpan terenkripsi (maksimal 2 MB, berformat JPG/PNG/PDF) |
| RekeningKoperasi, BuktiPembayaran | Rekening tujuan transfer dan bukti bayar yang menunggu verifikasi |
| Notifikasi, JejakAudit | Pemberitahuan untuk pengguna dan catatan perubahan penting |
| PrediksiTunggakan | Hasil model risiko tunggakan (`tinggi` / `sedang` / `rendah`) |
| PercakapanAsisten, Eskalasi | Riwayat chat asisten virtual dan keluhan yang diteruskan ke pengurus |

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

Setelah menjalankan `npm run db:seed` lalu `npm run db:seed:data-science`, isinya sebagai berikut:

| Tabel | Jumlah | Keterangan |
|---|---|---|
| Anggota | 365 | 362 anggota historis dan 3 anggota contoh |
| PengajuanGadai | 7.163 | 6.395 selesai, 531 ditolak, 237 dibatalkan |
| TransaksiGadai | 6.395 | 5.376 ditebus, 403 dilelang, 616 masih aktif |
| PembayaranBunga | 21.744 | 21.621 valid, 123 batal |

Data historis mencakup November 2021 sampai Oktober 2026. Ada beberapa nilai yang tidak tercatat di buku koperasi lalu **diisi dengan perkiraan** saat cleaning, misalnya jam transaksi, tahun barang, dan lokasi simpan. Nilai-nilai ini cukup akurat untuk analisis secara keseluruhan, tetapi bukan catatan asli per transaksi.
