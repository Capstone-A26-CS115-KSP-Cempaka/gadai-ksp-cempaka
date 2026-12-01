# Ringkasan Evaluasi Model Prediksi Tunggakan

Hasil tahap 4 (`notebooks/ds_prediksi_tunggakan/04_evaluasi.ipynb`). Berkas `models/ds_prediksi_tunggakan_v1.joblib` (dilatih s.d. 31 Des 2025) dinilai **sekali** dengan **data uji 2026**: jatuh tempo 1 Januari sampai 31 Oktober 2026, 5.386 baris, 21,41% menunggak. Fitur, setelan, jumlah pohon, dan ambang tidak diubah.

## Hasil: lolos

| Ukuran | Syarat | Hasil uji 2026 | Status |
|---|---|---|---|
| PR-AUC | lebih tinggi dari aturan B (0,678) | 0,753 | Lolos |
| Recall label tinggi | ≥ 70% | 77,28% | Lolos |
| Kalibrasi | selisih ≤ 5 poin | 1,11 poin | Lolos |

## Kinerja

| Model | Data | PR-AUC | ROC-AUC | Capture@20% | Brier |
|---|---|---|---|---|---|
| Aturan B | validasi 2025 | 0,646 | 0,848 | 67,4% | – |
| Aturan B | uji 2026 | 0,678 | 0,863 | 69,1% | – |
| LightGBM v1 | validasi 2025 | 0,718 | 0,855 | 67,5% | 0,092 |
| **LightGBM v1** | **uji 2026** | **0,753** | **0,872** | **69,2%** | **0,090** |

- Kinerja tidak turun di data baru. Sebagian kenaikan datang dari datanya: persen menunggak lebih tinggi (21,41% vs 19,98%) dan aturan B ikut naik. Dibanding tebakan acak, model tetap di tingkat yang sama (3,52 kali di uji, 3,59 kali di validasi).
- Keunggulan atas aturan B ada di urutan teratas: 41,5% vs 36,8% tunggakan tertangkap di 10% gadai teratas. Mulai 20% teratas keduanya hampir sama.
- Angka peluang tetap tepat: rata-rata peluang 21,84% vs aktual 21,41%, dengan selisih per kelompok 1,11 poin (validasi 1,96).

## Label risiko

| Label | Porsi gadai | Benar menunggak | Porsi semua tunggakan |
|---|---|---|---|
| tinggi | 27,92% | 59,24% | 77,28% |
| sedang | 16,62% | 10,39% | 8,07% |
| rendah | 55,46% | 5,66% | 14,66% |

Label tinggi: recall 77,28% (+1,83 poin dari validasi), presisi 59,24% (+4,75), F1 67,07%. Arti label tidak berubah, jadi ambang 0,17 dan 0,10 tetap dipakai. Bila aturan B diberi porsi gadai yang sama, hasilnya hampir setara (recall 76,58%, presisi 58,71%). Nilai tambah model pada daftar label tinggi terutama berupa angka peluang dan kalimat alasan.

## Kelompok yang lemah

| Kelompok | Baris | Menunggak | PR-AUC | ROC-AUC | Recall tinggi |
|---|---|---|---|---|---|
| Jatuh tempo pertama | 1.058 | 11,9% | 0,385 | 0,747 | 56,3% |
| Jatuh tempo ke-2 dst. | 4.328 | 23,7% | 0,785 | 0,887 | 79,8% |
| Kec. Gemarang (terlemah) | 319 | 17,6% | 0,567 | 0,830 | 67,9% |
| TV (terlemah) | 468 | 19,7% | 0,725 | 0,814 | 72,8% |
| Perhiasan Emas | 788 | 10,8% | 0,581 | 0,861 | 63,5% |

Jatuh tempo pertama tetap titik lemah utama, sama dengan validasi. Semua kecamatan dan jenis barang ≥ 100 baris punya ROC-AUC ≥ 0,81.

## Stabilitas per bulan

PR-AUC 0,592 (Januari) sampai 0,836 (September); recall label tinggi 64,8% sampai 84,2%. Recall di bawah 70% terjadi di Januari (64,8%) dan Mei (68,5%). Tidak ada tren menurun selama 10 bulan.

## Alasan

- Peran fitur (rata-rata |sumbangan|): `tertunggak_saat_prediksi` 42,6% · `rasio_telat_anggota` 17,1% · `rasio_telat_terakhir` 9,9% · `jenis_barang` 6,7% · `log_pinjaman` 6,6% · `rasio_disetujui` 6,0% · `bulan_jatuh_tempo` 5,2% · `bulan_ke` 2,5% · `kecamatan` 2,2% · `gadai_lain_tertunggak` 1,2%. Ukuran ini berbeda dengan tahap 3, yang memakai *gain* (`tertunggak_saat_prediksi` 63,4%), jadi angkanya tidak bisa dibandingkan langsung. Urutan tiga fitur perilaku bayar tetap teratas.
- Semua gadai berlabel tinggi punya alasan. Alasan pertamanya 62,3% berupa bunga yang belum dibayar dan 29,5% berupa rasio telat anggota.
- Pada label rendah, alasannya lemah (bulan, wilayah, jenis barang), karena tidak ada faktor kuat yang menaikkan risiko.
- **Tindak lanjut (tampilan Pengurus, 29 Nov 2026):** temuan ini menjadi dasar aturan alasan baru. Sejak tampilan Pengurus (29 Nov 2026), alasan hanya menyebut **fakta perilaku bayar** (bunga tertunggak, rasio telat semua dan 6 jatuh tempo terakhir, gadai lain yang menunggak), paling banyak 2, dan arahnya mengikuti label: tinggi/sedang menyebut yang paling menaikkan risiko, rendah menyebut yang paling menurunkan risiko. Wilayah, jenis barang, pinjaman, dan bulan tetap dipakai model tetapi tidak disebut karena terlalu lemah sebagai penjelasan. Angka 62,3%/29,5% di atas memakai aturan lama.

## Catatan untuk tahap berikutnya

- **Model produksi:** `python scripts/ds_prediksi_tunggakan_latih.py --produksi --keluar models/ds_prediksi_tunggakan_v1_produksi.joblib` (seluruh data s.d. 31 Okt 2026, pilihan sama). Berkas sudah dibuat dari 26.117 jatuh tempo (20,91% menunggak) dan inilah yang dipakai API.
- Catat PR-AUC dan recall label tinggi per bulan setelah dipakai, lalu latih ulang secara berkala.
