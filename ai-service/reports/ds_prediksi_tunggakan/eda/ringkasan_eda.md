# Ringkasan EDA Prediksi Tunggakan

Sumber: `notebooks/ds_prediksi_tunggakan/01_eda.ipynb`. Data historis koperasi (data asli yang telah disesuaikan untuk menjaga kerahasiaan) dari `dashboard/data/processed/`, tercatat sampai 31 Oktober 2026 (WIB).

## Unit data dan label

- Satu baris = satu gadai pada satu jatuh tempo. Jatuh tempo ke-n = tanggal gadai + n bulan (BR-03).
- **Menunggak** = bunga sampai bulan ke-n belum lunas pada akhir hari jatuh tempo (23.59 WIB), dan gadai belum ditebus atau dilelang sebelum hari itu. Ditebus pada hari jatuh tempo = tidak menunggak. **Tanpa toleransi hari.**
- Prediksi dibuat saat gadai aktif (bulan ke-1) atau setelah jatuh tempo sebelumnya lewat. Fitur hanya boleh memakai data sebelum waktu itu.
- Hasil: 6.395 gadai → 5.418 gadai punya jatuh tempo → **26.117 baris, 20,91% menunggak**.

## Temuan utama

| Kode | Temuan |
|---|---|
| EDA-01 | Data bersih: tidak ada kode ganda, pembayaran selalu berurutan. 866 gadai ditebus sebelum jatuh tempo pertama, 123 pembayaran batal dibuang. |
| EDA-02 | 20,91% menunggak, stabil 19,98%–21,96% per tahun. Rasio lancar : menunggak = 3,8 : 1. |
| EDA-03 | Puncak pada jatuh tempo Juli–September (24,30%–25,44%). Lebaran dan hari jatuh tempo tidak berpengaruh. |
| EDA-04 | Rasio telat anggota > 50% → 61,97% menunggak, belum pernah telat → 6,27%. Pernah dilelang → 39,00%. Lama anggota dan urutan gadai tidak berpengaruh. |
| EDA-05 | 1–3 bulan tertunggak saat prediksi → 76,67%–80,41% menunggak, tanpa tunggakan → 9,32% (AUC 0,823). |
| EDA-06 | Emas 10,72%, Rice Cooker 32,80%. Pinjaman disetujui < 80% dari yang diminta → 38,91%. |
| EDA-07 | Hanya 0,83% pembayaran telat 1–3 hari. Toleransi 3 hari hanya menurunkan label 20,91% → 19,30%, jadi tidak dipakai. |
| EDA-08 | Jatuh tempo pertama 11,31% menunggak. Sinyalnya dari riwayat anggota (AUC 0,710) dan rasio pinjaman (0,650–0,658). |
| EDA-09 | Latih 14.899 / validasi 5.832 / uji 5.386 baris, menunggak 21,10% / 19,98% / 21,41%. |

## Keputusan untuk tahap berikutnya

- Satu model, dengan fitur `jatuh_tempo_pertama` dan `bulan_ke`. Jatuh tempo pertama dievaluasi terpisah.
- Bobot kelas sekitar 3,8 : 1 diuji di tahap model (akhirnya tidak dipakai, MD-03). Metrik: PR-AUC, recall, F1. Akurasi tidak dipakai.
- Pembagian menurut tanggal jatuh tempo: latih s.d. 2024, validasi 2025, uji Jan–Okt 2026.
- Patokan yang harus dikalahkan: "menunggak bila bulan lalu menunggak" dan tebakan acak (presisi 20,9%).
- Kandidat fitur: `kandidat_fitur.csv` (16 fitur; utama: bulan tertunggak saat prediksi, label bulan lalu, rasio telat anggota, riwayat lelang, jenis barang, dan rasio pinjaman).
- Integrasi: gadai yang ditebus sebelum jatuh tempo pertama tetap diprediksi saat aktif, tetapi `hasil_aktual` dibiarkan kosong.
