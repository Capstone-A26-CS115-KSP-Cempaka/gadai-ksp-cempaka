# Kamus Fitur Prediksi Tunggakan

Rumus semua fitur ada di `app/ds_prediksi_tunggakan/fitur.py` (`hitung_fitur()`). Fungsi ini dipakai saat melatih model dan saat API melayani prediksi. Pemilihan kandidat fitur dibahas di `notebooks/ds_prediksi_tunggakan/02_fitur.ipynb`, dan pilihan akhirnya di `03_model.ipynb` (MD-04).

**Waktu prediksi** = saat gadai aktif (untuk jatuh tempo pertama) atau setelah jatuh tempo sebelumnya lewat (untuk jatuh tempo berikutnya). Setiap fitur hanya memakai kejadian **sebelum** waktu ini. Hal ini diuji oleh `tests/ds_prediksi_tunggakan/test_fitur_kebocoran.py`.

## Fitur yang dipakai model (9)

Tahap 2 memilih 11 kandidat. Di tahap 3 (MD-04), `pernah_dilelang` dan `kecamatan` dibuang karena tidak menaikkan PR-AUC, sehingga model v2 (`FITUR` di `model.py`) memakai 9 fitur.

Alasan untuk Pengurus hanya menyebut **fakta perilaku bayar** (4 fitur teratas di tabel), paling banyak 2, dan arahnya mengikuti label: tinggi/sedang menyebut yang paling menaikkan risiko (naik), rendah menyebut yang paling menurunkan risiko (turun). Fitur lain tetap dipakai model tetapi tidak disebut karena terlalu lemah sebagai penjelasan. Kalimatnya dibuat oleh `_kalimat()` di `model.py`: satu bentuk untuk satu fakta, hitungan "x dari n" (jumlah jatuh tempo, bukan persen), huruf besar hanya di awal.

| Fitur | Arti | Cara hitung | Contoh kalimat alasan |
|---|---|---|---|
| `tertunggak_saat_prediksi` | Bulan bunga gadai ini yang sudah lewat jatuh tempo tetapi belum dibayar | bulan ke-n − 1 − bulan terbayar terbesar sebelum waktu prediksi (0–4) | naik: "Tunggakan 2 bulan" · turun: "Tanpa tunggakan" |
| `rasio_telat_anggota` | Seberapa sering anggota menunggak | jatuh tempo menunggak ÷ jatuh tempo yang sudah lewat, semua gadai anggota; kosong bila belum ada riwayat | naik: "Telat 8 dari 9" / "Anggota baru" · turun: "Tidak pernah telat" / "Jarang telat (2 dari 14)" (telat ≤ 20%) |
| `rasio_telat_terakhir` | Pola telat terbaru | rasio telat 6 jatuh tempo terakhir anggota; kosong bila belum ada riwayat | naik: "Telat 3 dari 6 terakhir" · turun: "6 terakhir tepat waktu" (tidak disebut bila riwayat ≤ 6 jatuh tempo, karena sama dengan seluruh riwayat) |
| `gadai_lain_tertunggak` | Gadai lain milik anggota yang sedang menunggak | jumlah gadai lain yang aktif dan punya bunga lewat jatuh tempo yang belum dibayar | naik: "1 gadai lain menunggak" |
| `bulan_ke` | Urutan jatuh tempo yang diprediksi | 1 = jatuh tempo pertama | – |
| `jenis_barang` | Jenis barang jaminan (kategori) | jenis barang gadai; jenis yang tidak ada di data latih dianggap kosong | – |
| `rasio_disetujui` | Keputusan pengurus atas permintaan pinjaman | pinjaman disetujui ÷ pinjaman diminta | – |
| `log_pinjaman` | Besar pinjaman | log(pinjaman disetujui) | – |
| `bulan_jatuh_tempo` | Musim | bulan kalender jatuh tempo (1–12) | – |

Kolom `alasan` pada tabel `PrediksiTunggakan` (maksimal 200 karakter) berisi paling banyak 2 kalimat di atas, sesuai arah label. Contoh tinggi: *"Tunggakan 2 bulan · telat 57 dari 84"*; contoh rendah: *"Tanpa tunggakan · jarang telat (3 dari 77)"*. Bila tidak ada fakta yang cocok, dipakai kalimat cadangan: *"Riwayat baik, risiko dari pinjaman"* (tinggi/sedang) atau *"Tidak ada tanda risiko"* (rendah).

## Fitur yang dihitung tetapi tidak dipakai model (9)

| Fitur | Alasan dibuang |
|---|---|
| `pernah_dilelang` | Manfaatnya kecil (+0,0013 PR-AUC) dan porsinya terus naik (19% latih → 37% uji); dibuang di MD-04 |
| `kecamatan` | Tidak ada kolom kecamatan di database (harus diambil dari teks alamat), dan membuangnya tidak menurunkan PR-AUC; dibuang di MD-04. Tetap dihitung untuk memeriksa hasil per wilayah di `04_evaluasi.ipynb` |
| `menunggak_bulan_lalu` | Sama persis dengan `tertunggak_saat_prediksi` > 0 |
| `jatuh_tempo_pertama` | Sama dengan `bulan_ke` = 1; tetap dipakai untuk evaluasi terpisah |
| `jumlah_jt_riwayat` | Terus bertambah sejak 2021; 30% baris uji di luar rentang data latih. Tetap dipakai kalimat alasan untuk menentukan N pada "telat X dari N" |
| `gadai_aktif_lain` | Tidak membedakan (AUC 0,502) |
| `lama_anggota_th` | Tidak membedakan dan bergeser dari waktu ke waktu |
| `rasio_maks` | Tumpang tindih dengan `rasio_disetujui` (korelasi 0,85) |
| `tanggal_jatuh_tempo` | Daya pembeda lemah (AUC 0,527) |

## Data yang dikirim backend saat meminta prediksi

Kontrak `POST /api/v1/prediction/next-action`. Semuanya untuk **satu anggota**, dan hanya data yang sudah terjadi.

| Data | Kolom |
|---|---|
| Gadai yang diprediksi | kode, tanggal gadai, jenis barang, pinjaman diminta, pinjaman disetujui, pinjaman maksimal acuan |
| Semua gadai anggota (termasuk yang sudah selesai) | kode, tanggal gadai, tanggal tebus, tanggal lelang, jenis barang |
| Pembayaran bunga valid semua gadai anggota | kode gadai, tanggal bayar, bulan sampai |
| Anggota | kode anggota, tanggal daftar |

Pembayaran yang dibatalkan tidak dikirim. Semua waktu dalam WIB. Sejak v2, backend tidak lagi mengirim kecamatan; bila backend lama masih mengirimnya, API mengabaikannya.
