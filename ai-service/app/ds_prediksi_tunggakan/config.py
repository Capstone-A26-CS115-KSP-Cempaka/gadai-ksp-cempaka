"""Pengaturan prediksi tunggakan (tim DS): lokasi data, batas data, dan pembagian waktu."""

import os
from pathlib import Path

import pandas as pd

AI_SERVICE = Path(__file__).resolve().parents[2]
REPO = AI_SERVICE.parent

# Data latih = CSV seeder hasil cleaning dashboard (isi basis data aplikasi). Bisa diganti lewat env.
DATA_SUMBER = Path(os.getenv("DS_DATA_SUMBER", REPO / "dashboard" / "data" / "processed"))
DATA_DS = AI_SERVICE / "data" / "ds_prediksi_tunggakan"
DATA_PROCESSED = DATA_DS / "processed"          # hasil olahan lokal, tidak masuk git
LAPORAN = AI_SERVICE / "reports" / "ds_prediksi_tunggakan"
FONT = REPO / "dashboard" / "assets" / "fonts"  # Space Grotesk + DM Sans, sama dengan dasbor

ZONA = "Asia/Jakarta"
BATAS_DATA = pd.Timestamp("2026-10-31 23:59:59")  # data tercatat sampai akhir 31 Okt 2026 (WIB)

# Pembagian menurut tanggal jatuh tempo: latih s.d. 2024, validasi 2025, uji 2026.
AWAL_VALIDASI = pd.Timestamp("2025-01-01")
AWAL_UJI = pd.Timestamp("2026-01-01")

# K-10: 4 bulan bunga tidak dibayar → masa tenggang 1 bulan → lelang bulan ke-5.
BATAS_LELANG_BULAN = 4

# 1 Syawal menurut kalender libur nasional (dipakai untuk melihat efek Lebaran, jendela ±30 hari).
IDUL_FITRI = pd.to_datetime(["2022-05-02", "2023-04-22", "2024-04-10", "2025-03-31", "2026-03-20"])
