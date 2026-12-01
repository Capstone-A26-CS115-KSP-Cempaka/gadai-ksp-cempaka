# Ringkasan Model Prediksi Tunggakan

Hasil tahap 3 (`notebooks/ds_prediksi_tunggakan/03_model.ipynb`). Model memperkirakan **peluang sebuah gadai menunggak pada jatuh tempo berikutnya**, lalu memberi label risiko dan kalimat alasan untuk Pengurus.

Semua angka di bawah dihitung pada **data validasi 2025** (5.832 jatuh tempo, 19,98% menunggak). Data validasi ini juga dipakai untuk memilih model, jadi angka akhir yang jujur baru didapat dari data uji 2026 di `04_evaluasi.ipynb`.

## Model final

| Bagian | Isi |
|---|---|
| Algoritma | LightGBM, tanpa bobot kelas, tanpa kalibrasi |
| Fitur (10) | `tertunggak_saat_prediksi`, `bulan_ke`, `rasio_telat_anggota`, `rasio_telat_terakhir`, `gadai_lain_tertunggak`, `kecamatan`, `jenis_barang`, `rasio_disetujui`, `log_pinjaman`, `bulan_jatuh_tempo` |
| Setelan | `num_leaves` 7, `learning_rate` 0,05, `min_child_samples` 100, `colsample_bytree` 0,6, `subsample` 0,7, `reg_lambda` 5, 227 pohon |
| Label risiko | tinggi: peluang ≥ 0,17 · sedang: 0,10 sampai < 0,17 · rendah: < 0,10 |
| Alasan | Paling banyak 2 fakta perilaku bayar; tinggi/sedang = yang paling menaikkan risiko, rendah = yang paling menurunkan risiko (aturan diperbarui saat tampilan Pengurus) |
| Berkas | `models/ds_prediksi_tunggakan_v1.joblib` (dilatih s.d. 31 Des 2025, 20.731 jatuh tempo) |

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
| **LightGBM final (10 fitur)** | **0,718** | **0,855** | **67,5%** | **0,092** |

PR-AUC tebakan acak = 0,200. Angka lengkap: `perbandingan_model.csv`.

## Keputusan

1. **LightGBM dengan pohon kecil** (MD-02). Semua 40 setelan yang dicoba (PR-AUC 0,705 sampai 0,719) lebih baik dari setelan bawaan dan dari semua patokan.
2. **Tanpa bobot kelas, tanpa kalibrasi** (MD-03). Bobot kelas menurunkan PR-AUC (0,719 → 0,688) dan membuat peluang terlalu tinggi 16,62 poin. Tanpa bobot, peluang hanya meleset 1,96 poin, jadi bisa ditampilkan apa adanya.
3. **`pernah_dilelang` dibuang** (MD-04). Manfaatnya hanya +0,0013 PR-AUC, sedangkan porsinya terus naik (19,1% latih → 32,5% validasi → 36,5% uji).
4. **Ambang tinggi 0,17** (MD-05, pilihan a: utamakan recall sekitar 75%). Ambang tertinggi dengan recall ≥ 75% adalah 0,1754, dibulatkan ke bawah.

## Label risiko

| Label | Porsi gadai | Benar menunggak | Porsi semua tunggakan |
|---|---|---|---|
| tinggi | 27,66% | 54,49% | 75,45% |
| sedang | 15,09% | 11,02% | 8,33% |
| rendah | 57,25% | 5,66% | 16,22% |

Label tinggi: recall 75,45%, presisi 54,49%, F1 63,28%. Ambang bisa dinaikkan tanpa melatih ulang bila daftar perlu lebih ringkas (contoh: ambang 0,30 → 19,24% gadai, recall 67,04%, presisi 69,61%).

## Peran fitur

`tertunggak_saat_prediksi` 63,4% · `rasio_telat_terakhir` 16,1% · `rasio_telat_anggota` 8,3% · `log_pinjaman` 2,5% · `jenis_barang` 2,4% · `rasio_disetujui` 2,1% · `bulan_ke` 2,0% · `bulan_jatuh_tempo` 1,9% · `kecamatan` 1,0% · `gadai_lain_tertunggak` 0,3%

Tiga fitur perilaku bayar menyumbang 87,8%.

## Batas kemampuan: jatuh tempo pertama

| Kelompok | Baris | Menunggak | PR-AUC | ROC-AUC | Recall tinggi | Presisi tinggi |
|---|---|---|---|---|---|---|
| Jatuh tempo pertama | 1.129 | 10,9% | 0,287 | 0,737 | 47,2% | 29,2% |
| Jatuh tempo ke-2 dst. | 4.703 | 22,2% | 0,752 | 0,868 | 78,8% | 58,1% |

Saat gadai baru aktif belum ada bunga yang tertunggak, jadi prediksinya lebih kasar (tetap 2,63 kali tebakan acak). Prediksi jauh lebih tajam mulai jatuh tempo kedua. Karena itu prediksi dihitung ulang setiap ada pembayaran bunga.

## Contoh hasil

| Peluang | Label | Alasan |
|---|---|---|
| 0,965 | tinggi | 2 bulan bunga belum dibayar · sering telat: 86% jatuh tempo sebelumnya |
| 0,123 | sedang | telat 2 dari 6 jatuh tempo terakhir · 1 gadai lain sedang menunggak |
| 0,027 | rendah | tidak ada bunga tertunggak · biasa tepat waktu: telat hanya 10% |

Contoh dari model produksi pada data uji 2026, dengan aturan alasan terbaru.

## Catatan untuk tahap berikutnya

- **Tahap 4 (evaluasi): selesai, lolos.** Data uji 2026: PR-AUC 0,753, recall tinggi 77,28%, selisih kalibrasi 1,11 poin. Rinciannya di `../evaluasi/ringkasan_evaluasi.md`. Model untuk API: `models/ds_prediksi_tunggakan_v1_produksi.joblib` (dilatih s.d. 31 Okt 2026).
- **API:** kirim semua kolom dari `hitung_fitur()` ke `model.alasan()`, bukan hanya 10 fitur model. Kalimat "telat X dari N jatuh tempo terakhir" memakai `jumlah_jt_riwayat` untuk menentukan N; bila kolom itu tidak ada, `alasan()` menolak dengan `ValueError`.
- **Pemasangan:** `lightgbm==4.7.0` ditambahkan ke `requirements.txt`. Di image Linux slim perlu paket `libgomp1`.
