# Kamus Fitur Prediksi Tunggakan

Rumus semua fitur ada di `app/ds_prediksi_tunggakan/fitur.py` (`hitung_fitur()`). Fungsi ini dipakai saat melatih model dan saat API melayani prediksi. Pemilihan fitur dibahas di `notebooks/ds_prediksi_tunggakan/02_fitur.ipynb`.

**Waktu prediksi** = saat gadai aktif (untuk jatuh tempo pertama) atau setelah jatuh tempo sebelumnya lewat (untuk jatuh tempo berikutnya). Setiap fitur hanya memakai kejadian **sebelum** waktu ini. Hal ini diuji oleh `tests/ds_prediksi_tunggakan/test_fitur_kebocoran.py`.

## Fitur yang dipakai model (11)

> **Pembaruan tahap 3 (`03_model.ipynb`, MD-04):** `pernah_dilelang` akhirnya dibuang dari model final, sehingga model memakai **10 fitur** (`FITUR` di `model.py`). Manfaatnya hanya +0,0013 PR-AUC, sedangkan porsinya terus naik (19% latih → 37% uji). Kalimat alasan dibuat oleh `_kalimat()` di `model.py`.

> **Pembaruan alasan (tampilan Pengurus):** Sejak tampilan Pengurus (29 Nov 2026), alasan hanya menyebut **fakta perilaku bayar** (bunga tertunggak, rasio telat semua dan 6 jatuh tempo terakhir, gadai lain yang menunggak), paling banyak 2, dan arahnya mengikuti label: tinggi/sedang menyebut yang paling menaikkan risiko, rendah menyebut yang paling menurunkan risiko. Wilayah, jenis barang, pinjaman, dan bulan tetap dipakai model tetapi tidak disebut karena terlalu lemah sebagai penjelasan. Kolom "Contoh kalimat alasan" di bawah memperlihatkan kalimat yang masih dipakai; baris bertanda – tidak lagi disebut.

| Fitur | Arti | Cara hitung | Contoh kalimat alasan |
|---|---|---|---|
| `tertunggak_saat_prediksi` | Bulan bunga gadai ini yang sudah lewat jatuh tempo tetapi belum dibayar | bulan ke-n − 1 − bulan terbayar terbesar sebelum waktu prediksi (0–4) | naik: "2 bulan bunga belum dibayar" · turun: "tidak ada bunga tertunggak" |
| `bulan_ke` | Urutan jatuh tempo yang diprediksi | 1 = jatuh tempo pertama | – |
| `rasio_telat_anggota` | Seberapa sering anggota menunggak | jatuh tempo menunggak ÷ jatuh tempo yang sudah lewat, semua gadai anggota; kosong bila belum ada riwayat | naik: "sering telat: 52% jatuh tempo sebelumnya" / "telat 30% dari jatuh tempo sebelumnya" / "anggota baru, belum ada riwayat bayar" · turun: "biasa tepat waktu: telat hanya 5%" / "selalu tepat waktu di jatuh tempo sebelumnya" |
| `rasio_telat_terakhir` | Pola telat terbaru | rasio telat 6 jatuh tempo terakhir anggota; kosong bila belum ada riwayat | naik: "telat 3 dari 6 jatuh tempo terakhir" · turun: "6 jatuh tempo terakhir selalu tepat waktu" |
| `pernah_dilelang` | Anggota pernah kehilangan barang karena lelang | 1 bila ada gadai anggota yang dilelang sebelum waktu prediksi | – (fitur dibuang) |
| `gadai_lain_tertunggak` | Gadai lain milik anggota yang sedang menunggak | jumlah gadai lain yang aktif dan punya bunga lewat jatuh tempo yang belum dibayar | "1 gadai lain sedang menunggak" |
| `kecamatan` | Wilayah anggota (kategori) | kecamatan dari alamat; kecamatan dengan < 150 baris latih menjadi `gabungan` | – |
| `jenis_barang` | Jenis barang jaminan (kategori) | jenis barang gadai | – |
| `rasio_disetujui` | Keputusan pengurus atas permintaan pinjaman | pinjaman disetujui ÷ pinjaman diminta | – |
| `log_pinjaman` | Besar pinjaman | log(pinjaman disetujui) | – |
| `bulan_jatuh_tempo` | Musim | bulan kalender jatuh tempo (1–12) | – |

Kolom `alasan` pada tabel `PrediksiTunggakan` (maksimal 200 karakter) berisi paling banyak 2 kalimat di atas, sesuai arah label. Contoh tinggi: *"2 bulan bunga belum dibayar · sering telat: 86% jatuh tempo sebelumnya"*; contoh rendah: *"tidak ada bunga tertunggak · biasa tepat waktu: telat hanya 10%"*.

## Fitur yang dihitung tetapi tidak dipakai (7)

| Fitur | Alasan dibuang |
|---|---|
| `menunggak_bulan_lalu` | Sama persis dengan `tertunggak_saat_prediksi` > 0 |
| `jatuh_tempo_pertama` | Sama dengan `bulan_ke` = 1; tetap dipakai untuk evaluasi terpisah |
| `jumlah_jt_riwayat` | Terus bertambah sejak 2021; 30% baris uji di luar rentang data latih |
| `gadai_aktif_lain` | Tidak membedakan (AUC 0,502) |
| `lama_anggota_th` | Tidak membedakan dan bergeser dari waktu ke waktu |
| `rasio_maks` | Tumpang tindih dengan `rasio_disetujui` (korelasi 0,85) |
| `tanggal_jatuh_tempo` | Daya pembeda lemah (AUC 0,527) |

## Data yang dikirim backend saat meminta prediksi

Bahan kontrak `POST /api/v1/prediction/next-action` (tahap 5). Semuanya untuk **satu anggota**, dan hanya data yang sudah terjadi.

| Data | Kolom |
|---|---|
| Gadai yang diprediksi | kode, tanggal gadai, jenis barang, pinjaman diminta, pinjaman disetujui, pinjaman maksimal acuan |
| Semua gadai anggota (termasuk yang sudah selesai) | kode, tanggal gadai, tanggal tebus, tanggal lelang, jenis barang |
| Pembayaran bunga valid semua gadai anggota | kode gadai, tanggal bayar, bulan sampai |
| Anggota | tanggal daftar, kecamatan |

Pembayaran yang dibatalkan tidak dikirim. Semua waktu dalam WIB.
