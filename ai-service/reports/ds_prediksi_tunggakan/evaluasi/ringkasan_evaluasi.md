# Ringkasan Evaluasi Model Prediksi Tunggakan

Hasil tahap 4 (`notebooks/ds_prediksi_tunggakan/04_evaluasi.ipynb`). Berkas `models/ds_prediksi_tunggakan_v2.joblib` (`lgbm-2.0`, dilatih s.d. 31 Des 2025) dinilai dengan **data uji 2026**: jatuh tempo 1 Januari sampai 31 Oktober 2026, 5.386 baris, 21,41% menunggak. Fitur, setelan, jumlah pohon, dan ambang tidak diubah.

**Catatan v2:** data uji ini sudah pernah dipakai untuk menilai v1. Perubahan v2 (membuang `kecamatan`, label tinggi menjadi peluang ≥ 75%) diputuskan sesudahnya, jadi penilaian ini tidak sepenuhnya "buta". Semua pilihan yang dicari dari data (fitur, jumlah pohon, batas sedang 0,16) tetap dipilih dari data validasi 2025, dan ambang 0,75 adalah keputusan tim. Penilaian yang benar-benar baru datang dari data setelah Oktober 2026 (`hasil_aktual`).

## Hasil: lolos

| Ukuran | Syarat | Hasil uji 2026 | Status |
|---|---|---|---|
| PR-AUC | lebih tinggi dari aturan B (0,678) | 0,753 | Lolos |
| Recall label tinggi + sedang | ≥ 70% | 78,14% | Lolos |
| Presisi label tinggi | ≥ 75% | 88,54% | Lolos |
| Kalibrasi | selisih ≤ 5 poin | 1,44 poin | Lolos |

## Kinerja

| Model | Data | PR-AUC | ROC-AUC | Capture@20% | Brier |
|---|---|---|---|---|---|
| Aturan B | validasi 2025 | 0,646 | 0,848 | 67,4% | – |
| Aturan B | uji 2026 | 0,678 | 0,863 | 69,1% | – |
| LightGBM v2 | validasi 2025 | 0,719 | 0,857 | 68,2% | 0,092 |
| **LightGBM v2** | **uji 2026** | **0,753** | **0,875** | **69,3%** | **0,090** |
| LightGBM v1 (pembanding) | uji 2026 | 0,753 | 0,872 | 69,2% | 0,090 |

- Kinerja tidak turun di data uji, dan setara v1. Sebagian kenaikan dari validasi datang dari datanya: persen menunggak lebih tinggi (21,41% vs 19,98%) dan aturan B ikut naik. Dibanding tebakan acak, model tetap di tingkat yang sama (3,52 kali di uji, 3,60 kali di validasi).
- Keunggulan atas aturan B ada di urutan teratas: 41,7% vs 36,8% tunggakan tertangkap di 10% gadai teratas. Mulai 20% teratas keduanya hampir sama.
- Angka peluang tetap tepat: rata-rata peluang 21,86% vs aktual 21,41%, dengan selisih per kelompok 1,44 poin (validasi 1,96).

## Label risiko

| Label | Porsi gadai | Benar menunggak | Rata-rata peluang | Porsi semua tunggakan |
|---|---|---|---|---|
| tinggi (≥ 0,75) | 10,53% | 88,54% | 85,52% | 43,54% |
| sedang (0,16 sampai < 0,75) | 19,24% | 38,51% | 39,12% | 34,61% |
| rendah (< 0,16) | 70,24% | 6,66% | 7,59% | 21,86% |

- Tinggi + sedang: recall 78,14%, presisi 56,21%. Presisi dan recall label naik 1,4 sampai 3,9 poin dari validasi, jadi ambang 0,75 dan 0,16 tetap dipakai.
- Dibanding aturan B dengan porsi gadai yang sama: pada label tinggi, aturan B hanya tepat 79,37% (recall 39,03%), sedangkan model 88,54% (recall 43,54%). Pada tinggi + sedang keduanya hampir setara (aturan B: recall 78,40%, presisi 56,39%). Jadi keunggulan model ada di memilih gadai yang "hampir pasti telat", ditambah angka peluang dan kalimat alasan.

## Kelompok yang lemah

| Kelompok | Baris | Menunggak | PR-AUC | ROC-AUC | Recall tinggi + sedang |
|---|---|---|---|---|---|
| Jatuh tempo pertama | 1.058 | 11,9% | 0,381 | 0,755 | 58,7% |
| Jatuh tempo ke-2 dst. | 4.328 | 23,7% | 0,784 | 0,888 | 80,5% |
| Kec. Gemarang (terlemah) | 319 | 17,6% | 0,586 | 0,829 | 69,6% |
| TV (terlemah) | 468 | 19,7% | 0,730 | 0,820 | 72,8% |
| Perhiasan Emas | 788 | 10,8% | 0,578 | 0,862 | 62,4% |

- Jatuh tempo pertama tetap titik lemah utama, sama dengan validasi, dan tidak pernah berlabel tinggi.
- Kecamatan bukan lagi fitur model, tetapi hasil per wilayah tetap merata: ROC-AUC 0,829 sampai 0,887 untuk 7 kecamatan dengan ≥ 100 baris (v1: 0,830 sampai 0,894). Semua kecamatan dan jenis barang ≥ 100 baris punya ROC-AUC ≥ 0,82.

## Stabilitas per bulan

PR-AUC 0,592 (Januari) sampai 0,840 (September); recall tinggi + sedang 65,9% sampai 85,0%. Recall di bawah 70% terjadi di Januari (65,9%) dan Mei (69,4%). Presisi label tinggi selalu di atas 75% (78,4% sampai 95,9%). Tidak ada tren menurun selama 10 bulan.

## Alasan

- Peran fitur (rata-rata |sumbangan|): `tertunggak_saat_prediksi` 45,2% · `rasio_telat_anggota` 18,9% · `rasio_telat_terakhir` 9,1% · `log_pinjaman` 6,7% · `jenis_barang` 6,5% · `rasio_disetujui` 5,5% · `bulan_jatuh_tempo` 4,9% · `bulan_ke` 2,1% · `gadai_lain_tertunggak` 1,1%. Ukuran ini berbeda dengan tahap 3, yang memakai *gain*, jadi angkanya tidak bisa dibandingkan langsung. Urutan tiga fitur perilaku bayar tetap teratas.
- Alasan hanya menyebut fakta perilaku bayar, paling banyak 2, dan arahnya mengikuti label.
- Label tinggi: semua alasan menyebut tunggakan bunga, 85,71% juga menyebut kebiasaan telat anggota.
- Label sedang: paling sering telat di 6 jatuh tempo terakhir (88,64%) dan kebiasaan telat anggota (63,72%); hanya 36,67% yang sedang punya bunga tertunggak.
- Label rendah: semua alasan "Tanpa tunggakan", 80,11% ditambah riwayat bayar yang baik.
- Kalimat cadangan hanya dipakai 5 gadai. Kalimat terpanjang 48 karakter (batas 200).
- Bentuk kalimat: hitungan, bukan persen, mis. "Tunggakan 2 bulan · telat 88 dari 102" atau "Tanpa tunggakan · tidak pernah telat". "… dari 6 terakhir" tidak disebut bila riwayat anggota baru 6 jatuh tempo atau kurang.

## Catatan untuk tahap berikutnya

- **Model produksi:** `python scripts/ds_prediksi_tunggakan_latih.py --produksi` menghasilkan `models/ds_prediksi_tunggakan_v2_produksi.joblib` (seluruh data s.d. 31 Okt 2026, 26.117 jatuh tempo, 20,91% menunggak). Berkas inilah yang dipakai API.
- Catat PR-AUC, recall tinggi + sedang, dan presisi label tinggi per bulan setelah dipakai, lalu latih ulang secara berkala.
