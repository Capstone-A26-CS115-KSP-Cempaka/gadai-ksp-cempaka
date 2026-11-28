# Kamus Fitur Prediksi Tunggakan

Rumus semua fitur ada di `app/ds_prediksi_tunggakan/fitur.py` (`hitung_fitur()`). Fungsi ini dipakai saat melatih model dan saat API melayani prediksi. Pemilihan fitur dibahas di `notebooks/ds_prediksi_tunggakan/02_fitur.ipynb`.

**Waktu prediksi** = saat gadai aktif (untuk jatuh tempo pertama) atau setelah jatuh tempo sebelumnya lewat (untuk jatuh tempo berikutnya). Setiap fitur hanya memakai kejadian **sebelum** waktu ini. Hal ini diuji oleh `tests/ds_prediksi_tunggakan/test_fitur_kebocoran.py`.

## Fitur yang dipakai model (11)

> **Pembaruan tahap 3 (`03_model.ipynb`, MD-04):** `pernah_dilelang` akhirnya dibuang dari model final, sehingga model memakai **10 fitur** (`FITUR` di `model.py`). Manfaatnya hanya +0,0013 PR-AUC, sedangkan porsinya terus naik (19% latih → 37% uji). Kalimat alasan dibuat oleh `_kalimat()` di `model.py`.

| Fitur | Arti | Cara hitung | Contoh kalimat alasan |
|---|---|---|---|
| `tertunggak_saat_prediksi` | Bulan bunga gadai ini yang sudah lewat jatuh tempo tetapi belum dibayar | bulan ke-n − 1 − bulan terbayar terbesar sebelum waktu prediksi (0–4) | "2 bulan bunga belum dibayar" |
| `bulan_ke` | Urutan jatuh tempo yang diprediksi | 1 = jatuh tempo pertama | "jatuh tempo pertama gadai" |
| `rasio_telat_anggota` | Seberapa sering anggota menunggak | jatuh tempo menunggak ÷ jatuh tempo yang sudah lewat, semua gadai anggota; kosong bila belum ada riwayat | "telat 42% dari jatuh tempo sebelumnya" |
| `rasio_telat_terakhir` | Pola telat terbaru | rasio telat 6 jatuh tempo terakhir anggota; kosong bila belum ada riwayat | "telat 3 dari 6 jatuh tempo terakhir" |
| `pernah_dilelang` | Anggota pernah kehilangan barang karena lelang | 1 bila ada gadai anggota yang dilelang sebelum waktu prediksi | "pernah ada barang yang dilelang" |
| `gadai_lain_tertunggak` | Gadai lain milik anggota yang sedang menunggak | jumlah gadai lain yang aktif dan punya bunga lewat jatuh tempo yang belum dibayar | "1 gadai lain sedang menunggak" |
| `kecamatan` | Wilayah anggota (kategori) | kecamatan dari alamat; kecamatan dengan < 150 baris latih menjadi `gabungan` | "anggota wilayah Geger" |
| `jenis_barang` | Jenis barang jaminan (kategori) | jenis barang gadai | "barang jaminan Rice Cooker" |
| `rasio_disetujui` | Keputusan pengurus atas permintaan pinjaman | pinjaman disetujui ÷ pinjaman diminta | "pinjaman disetujui 75% dari yang diminta" |
| `log_pinjaman` | Besar pinjaman | log(pinjaman disetujui) | "pinjaman Rp12,5 juta" |
| `bulan_jatuh_tempo` | Musim | bulan kalender jatuh tempo (1–12) | "jatuh tempo bulan Agustus" |

Kolom `alasan` pada tabel `PrediksiTunggakan` (maksimal 200 karakter) disusun dari 1–3 fitur yang paling menaikkan risiko pada gadai itu, memakai kalimat di atas. Contoh: *"2 bulan bunga belum dibayar · telat 3 dari 6 jatuh tempo terakhir"*.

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
