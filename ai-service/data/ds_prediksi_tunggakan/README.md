# Data prediksi tunggakan (tim DS)

- Sumber data latih: CSV seeder `dashboard/data/processed/` (isi basis data aplikasi: data historis koperasi yang telah disesuaikan, s.d. 31 Okt 2026). Lokasinya diatur di `app/ds_prediksi_tunggakan/config.py` dan bisa diganti lewat env `DS_DATA_SUMBER`.
- `processed/`: hasil olahan lokal yang tidak masuk git, dibuat ulang dengan menjalankan notebook.
  - `unit_label.csv`: tabel unit gadai × jatuh tempo beserta label `menunggak` (dari `01_eda.ipynb`).
  - `fitur.csv`: unit beserta semua fitur `hitung_fitur()` (dari `02_fitur.ipynb`).
- Berkas model ada di `models/`: `ds_prediksi_tunggakan_v2.joblib` (s.d. 2025, untuk evaluasi) dan `ds_prediksi_tunggakan_v2_produksi.joblib` (s.d. Okt 2026, untuk API).
