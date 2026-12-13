# Ringkasan Model Prediksi Tunggakan

Hasil tahap 3 (`notebooks/ds_prediksi_tunggakan/03_model.ipynb`). Model memperkirakan **peluang sebuah gadai menunggak pada jatuh tempo berikutnya**, lalu memberi label risiko dan kalimat alasan untuk Pengurus.

Semua angka di bawah dihitung pada **data validasi 2025** (5.832 jatuh tempo, 19,98% menunggak). Data validasi ini juga dipakai untuk memilih model, jadi angka untuk laporan diambil dari data uji 2026 di `04_evaluasi.ipynb`.

## Perubahan dari v1 (Desember 2026)

- **`kecamatan` dibuang** dari fitur. Database tidak punya kolom kecamatan, jadi nilainya harus diambil dari teks alamat. Membuangnya tidak menurunkan PR-AUC (0,7192 → 0,7190). Model sekarang memakai 9 fitur dan 162 pohon.
- **Label risiko disusun ulang.** Tinggi sekarang berarti peluang ≥ 75% ("hampir pasti telat"), bukan ≥ 0,17. Batas sedang 0,16 dipilih agar tinggi + sedang tetap menangkap sekitar 75% tunggakan.
- Setelan, cara melatih, dan rumus fitur tidak berubah.

## Model final (v2)

| Bagian | Isi |
|---|---|
| Algoritma | LightGBM, tanpa bobot kelas, tanpa kalibrasi |
| Fitur (9) | `tertunggak_saat_prediksi`, `bulan_ke`, `rasio_telat_anggota`, `rasio_telat_terakhir`, `gadai_lain_tertunggak`, `jenis_barang`, `rasio_disetujui`, `log_pinjaman`, `bulan_jatuh_tempo` |
| Setelan | `num_leaves` 7, `learning_rate` 0,05, `min_child_samples` 100, `colsample_bytree` 0,6, `subsample` 0,7, `reg_lambda` 5, 162 pohon |
| Label risiko | tinggi: peluang ≥ 0,75 · sedang: 0,16 sampai < 0,75 · rendah: < 0,16 |
| Alasan | Paling banyak 2 fakta perilaku bayar; tinggi/sedang = yang paling menaikkan risiko, rendah = yang paling menurunkan risiko |
| Versi | `lgbm-2.0` |
| Berkas | `models/ds_prediksi_tunggakan_v2.joblib` (dilatih s.d. 31 Des 2025, 20.731 jatuh tempo) |

Semua pilihan dikunci di `app/ds_prediksi_tunggakan/model.py`. Berkas model dibuat ulang dengan:

```
python scripts/ds_prediksi_tunggakan_latih.py              # s.d. 2025, untuk 04_evaluasi
python scripts/ds_prediksi_tunggakan_latih.py --produksi   # seluruh data, untuk API
```

## Perbandingan model

| Model | PR-AUC | ROC-AUC | Capture@20% | Brier |
|---|---|---|---|---|
| Aturan A: bulan tertunggak | 0,585 | 0,791 | 64,3% | – |
| Aturan B: + rasio telat | 0,646 | 0,848 | 67,4% | – |
| Regresi logistik | 0,648 | 0,848 | 65,4% | 0,103 |
| LightGBM bawaan | 0,696 | 0,849 | 66,7% | 0,096 |
| LightGBM disetel (11 fitur) | 0,719 | 0,856 | 67,3% | 0,092 |
| **LightGBM final (9 fitur)** | **0,719** | **0,857** | **68,2%** | **0,092** |

PR-AUC tebakan acak = 0,200. Angka lengkap: `perbandingan_model.csv`.

## Keputusan

1. **LightGBM dengan pohon kecil** (MD-02). Semua 40 setelan yang dicoba (PR-AUC 0,705 sampai 0,719) lebih baik dari setelan bawaan dan dari semua patokan.
2. **Tanpa bobot kelas, tanpa kalibrasi** (MD-03). Bobot kelas menurunkan PR-AUC (0,719 → 0,688) dan membuat peluang terlalu tinggi 16,62 poin. Tanpa bobot, peluang hanya meleset 1,96 poin, jadi bisa ditampilkan apa adanya.
3. **`pernah_dilelang` dan `kecamatan` dibuang** (MD-04). Hasil empat versi fitur hampir sama:

   | Versi | Pohon | PR-AUC | PR-AUC jatuh tempo pertama |
   |---|---|---|---|
   | 11 fitur (semua kandidat) | 142 | 0,7192 | 0,2918 |
   | tanpa `pernah_dilelang` | 227 | 0,7179 | 0,2870 |
   | tanpa `kecamatan` | 227 | 0,7202 | 0,2852 |
   | **tanpa keduanya (9 fitur)** | **162** | **0,7190** | **0,2931** |

   `pernah_dilelang` porsinya terus naik (19,1% latih → 32,5% validasi → 36,5% uji). `kecamatan` hanya bisa diambil dari teks alamat.
4. **Ambang label** (MD-05). Tinggi = peluang ≥ 0,75 (keputusan tim). Batas sedang = ambang tertinggi dengan recall tinggi + sedang ≥ 75% (0,1696), dibulatkan ke bawah menjadi 0,16.

## Label risiko

| Label | Porsi gadai | Benar menunggak | Rata-rata peluang | Porsi semua tunggakan |
|---|---|---|---|---|
| tinggi | 9,09% | 87,17% | 84,86% | 39,66% |
| sedang | 19,55% | 37,02% | 40,03% | 36,22% |
| rendah | 71,36% | 6,75% | 7,66% | 24,12% |

Tinggi + sedang (daftar yang perlu ditindaklanjuti): 28,64% gadai, recall 75,88%, presisi 52,93%. Ambang bisa diubah tanpa melatih ulang (contoh: tinggi ≥ 0,80 → 6,94% gadai dengan presisi 88,64%; tinggi ≥ 0,50 → 16,02% gadai dengan presisi 76,87%).

## Peran fitur

`tertunggak_saat_prediksi` 68,7% · `rasio_telat_anggota` 13,3% · `rasio_telat_terakhir` 8,1% · `log_pinjaman` 2,4% · `jenis_barang` 2,1% · `bulan_ke` 2,0% · `rasio_disetujui` 1,6% · `bulan_jatuh_tempo` 1,5% · `gadai_lain_tertunggak` 0,3%

Tiga fitur perilaku bayar menyumbang 90,1%.

## Batas kemampuan: jatuh tempo pertama

| Kelompok | Baris | Menunggak | PR-AUC | ROC-AUC | Recall tinggi + sedang | Presisi tinggi + sedang |
|---|---|---|---|---|---|---|
| Jatuh tempo pertama | 1.129 | 10,9% | 0,293 | 0,748 | 50,4% | 29,8% |
| Jatuh tempo ke-2 dst. | 4.703 | 22,2% | 0,752 | 0,868 | 78,9% | 56,2% |

Saat gadai baru aktif belum ada bunga yang tertunggak, jadi prediksinya lebih kasar (tetap 2,69 kali tebakan acak) dan **tidak pernah berlabel tinggi**. Prediksi jauh lebih tajam mulai jatuh tempo kedua. Karena itu prediksi dihitung ulang setiap ada pembayaran bunga.

## Contoh hasil

| Peluang | Label | Alasan |
|---|---|---|
| 0,962 | tinggi | Tunggakan 2 bulan · telat 57 dari 84 |
| 0,318 | sedang | Telat 69 dari 108 · telat 3 dari 6 terakhir |
| 0,031 | rendah | Tanpa tunggakan · jarang telat (3 dari 77) |

Contoh dari model produksi v2 pada jatuh tempo 2026.

## Catatan untuk tahap berikutnya

- **Tahap 4 (evaluasi): selesai, lolos.** Data uji 2026: PR-AUC 0,753, recall tinggi + sedang 78,14%, presisi tinggi 88,54%, selisih kalibrasi 1,44 poin. Rinciannya di `../evaluasi/ringkasan_evaluasi.md`. Model untuk API: `models/ds_prediksi_tunggakan_v2_produksi.joblib` (dilatih s.d. 31 Okt 2026).
- **API:** kirim semua kolom dari `hitung_fitur()` ke `model.alasan()`, bukan hanya 9 fitur model. Kalimat "telat X dari N" memakai `jumlah_jt_riwayat` untuk menentukan N; bila kolom itu tidak ada, `alasan()` menolak dengan `ValueError`.
- **Pemasangan:** `lightgbm==4.7.0` ada di `requirements.txt`. Di image Linux slim perlu paket `libgomp1`.
