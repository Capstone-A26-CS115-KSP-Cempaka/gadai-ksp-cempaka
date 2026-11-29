"""Model prediksi tunggakan (tim DS): melatih, menyimpan, memprediksi, dan menyusun kalimat alasan.

Dipakai oleh notebooks/ds_prediksi_tunggakan/03_model.ipynb, scripts/ds_prediksi_tunggakan_latih.py,
dan API. Setelan dan ambang di bawah dipilih pada data validasi (2025) di 03_model.ipynb.
"""

from datetime import datetime

import joblib
import numpy as np
import pandas as pd
from lightgbm import LGBMClassifier
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score

from . import config
from .fitur import (FITUR_KATEGORI, FITUR_MODEL, JENDELA_TERAKHIR, hitung_fitur, pilih_kecamatan,
                    riwayat_label)
from .label import buat_label

VERSI = "lgbm-1.0"
LABEL_RISIKO = ("tinggi", "sedang", "rendah")
GABUNGAN = "gabungan"
BENIH = 42

# Dipilih pada data validasi 2025 di 03_model.ipynb.
# MD-04: pernah_dilelang dibuang (menaikkan PR-AUC hanya 0,0013, porsinya bergeser 19% → 37% di data uji).
FITUR = [f for f in FITUR_MODEL if f != "pernah_dilelang"]
# MD-02: terbaik dari 40 kombinasi acak; MD-03: tanpa bobot kelas (peluang sudah terkalibrasi).
SETELAN = {
    "num_leaves": 7, "learning_rate": 0.05, "min_child_samples": 100, "colsample_bytree": 0.6,
    "subsample": 0.7, "subsample_freq": 1, "reg_lambda": 5.0,
}
N_POHON = 227  # berhenti otomatis pada data validasi
# MD-05: tinggi = recall ≥ 75% di validasi (pilihan a); rendah = di bawah setengah rata-rata tunggakan.
AMBANG = {"tinggi": 0.17, "rendah": 0.10}

# Alasan untuk Pengurus hanya menyebut fakta perilaku bayar (UI tahap 7): fitur lain (wilayah, barang,
# pinjaman, bulan) tetap dihitung model tetapi terlalu lemah untuk menjelaskan "akan telat atau tidak".
FITUR_ALASAN = ["tertunggak_saat_prediksi", "rasio_telat_anggota", "rasio_telat_terakhir", "gadai_lain_tertunggak"]
MAKS_ALASAN = 2
BATAS_TEPAT_WAKTU = 0.20  # rasio telat ≤ ini boleh disebut "biasa tepat waktu" (rata-rata data latih ±21%)
# Kolom di luar fitur model yang dipakai kalimat alasan (lihat `alasan`).
KOLOM_ALASAN = ["jumlah_jt_riwayat"]
ANGGOTA_BARU = "anggota baru, belum ada riwayat bayar"
ALASAN_KOSONG = {
    "naik": "riwayat bayar cukup baik; risiko dari data pinjaman dan barang",  # fakta perilaku tidak menaikkan risiko
    "turun": "tidak ada tanda risiko dari riwayat bayar",
}


def buat_lgbm(setelan=None, n_pohon=None) -> LGBMClassifier:
    """LightGBM yang hasilnya sama setiap kali dilatih (benih tetap, deterministik)."""
    return LGBMClassifier(objective="binary", n_estimators=n_pohon or N_POHON, random_state=BENIH,
                          deterministic=True, force_row_wise=True, n_jobs=1, verbose=-1, **(setelan or SETELAN))


def siapkan_x(fitur_df: pd.DataFrame, kategori: dict, fitur=None) -> pd.DataFrame:
    """Kolom fitur model; kategori memakai daftar tetap dari data latih (kecamatan lain → gabungan)."""
    x = fitur_df[fitur or FITUR].copy()
    for kolom in FITUR_KATEGORI:
        if kolom not in x:
            continue
        nilai = x[kolom].astype(object)
        dikenal = nilai.isin(kategori[kolom])
        # kecamatan lain → gabungan; jenis barang yang belum pernah dilihat → kosong (ditangani LightGBM)
        nilai = nilai.where(dikenal, GABUNGAN if kolom == "kecamatan" else None)
        x[kolom] = pd.Categorical(nilai, categories=kategori[kolom])
    for kolom in x.columns.difference(FITUR_KATEGORI):
        x[kolom] = x[kolom].astype(float)
    return x


def label_risiko(peluang, ambang=None) -> np.ndarray:
    """tinggi: peluang ≥ ambang tinggi · sedang: ≥ ambang rendah · rendah: sisanya."""
    ambang = ambang or AMBANG
    p = np.asarray(peluang, dtype=float)
    return np.select([p >= ambang["tinggi"], p >= ambang["rendah"]], ["tinggi", "sedang"], "rendah")


def peluang(bundel: dict, fitur_df: pd.DataFrame) -> np.ndarray:
    """Peluang menunggak (0–1) per baris, tanpa pembulatan."""
    p = bundel["model"].predict_proba(siapkan_x(fitur_df, bundel["kategori"], bundel["fitur"]))[:, 1]
    if bundel.get("kalibrator") is not None:
        p = bundel["kalibrator"].predict(p)
    return np.clip(p, 0, 1)


def prediksi(bundel: dict, fitur_df: pd.DataFrame) -> pd.DataFrame:
    """Peluang menunggak (3 desimal, sesuai kolom Decimal(4,3)) dan label risiko per baris."""
    p = np.round(peluang(bundel, fitur_df), 3)
    return pd.DataFrame({"probabilitas_menunggak": p, "label_risiko": label_risiko(p, bundel["ambang"])},
                        index=fitur_df.index)


def kontribusi(bundel: dict, fitur_df: pd.DataFrame) -> pd.DataFrame:
    """Sumbangan tiap fitur terhadap skor risiko (log-odds) per baris; positif = menaikkan risiko."""
    x = siapkan_x(fitur_df, bundel["kategori"], bundel["fitur"])
    nilai = bundel["model"].predict(x, pred_contrib=True)
    return pd.DataFrame(np.asarray(nilai)[:, :-1], columns=bundel["fitur"], index=fitur_df.index)


def _persen(v) -> str:
    return f"{max(1, round(v * 100))}%" if v > 0 else "0%"


def _kalimat(fitur, b, arah: str) -> str | None:
    """Kalimat satu fakta perilaku bayar. arah "naik" = menjelaskan risiko, "turun" = menjelaskan aman.
    None bila fakta itu tidak layak disebut ke arah tersebut."""
    v = b[fitur]
    if fitur == "tertunggak_saat_prediksi":
        if arah == "naik":
            return f"{int(v)} bulan bunga belum dibayar" if v > 0 else None
        return "tidak ada bunga tertunggak" if v == 0 else None
    if fitur == "rasio_telat_anggota":
        if pd.isna(v):
            return ANGGOTA_BARU if arah == "naik" else None
        if arah == "naik":
            if v <= 0:
                return None
            return f"sering telat: {_persen(v)} jatuh tempo sebelumnya" if v >= 0.5 else f"telat {_persen(v)} dari jatuh tempo sebelumnya"
        if v == 0:
            return "selalu tepat waktu di jatuh tempo sebelumnya"
        return f"biasa tepat waktu: telat hanya {_persen(v)}" if v <= BATAS_TEPAT_WAKTU else None
    if fitur == "rasio_telat_terakhir":
        if pd.isna(v):
            return None
        n = int(min(JENDELA_TERAKHIR, b["jumlah_jt_riwayat"]))
        if arah == "naik":
            return f"telat {round(v * n)} dari {n} jatuh tempo terakhir" if v > 0 else None
        if v > 0 or n == 0 or b["rasio_telat_anggota"] == 0:  # "selalu tepat waktu" sudah disebut
            return None
        return "jatuh tempo terakhir tepat waktu" if n == 1 else f"{n} jatuh tempo terakhir selalu tepat waktu"
    if fitur == "gadai_lain_tertunggak":
        return f"{int(v)} gadai lain sedang menunggak" if arah == "naik" and v > 0 else None
    return None


def alasan(bundel: dict, fitur_df: pd.DataFrame, maks: int = MAKS_ALASAN) -> pd.Series:
    """Paling banyak 2 fakta perilaku bayar yang paling menentukan, digabung dengan " · ".

    Arahnya mengikuti label: tinggi/sedang → fakta yang paling MENAIKKAN risiko; rendah → fakta yang
    paling MENURUNKAN risiko (kenapa diperkirakan aman). Urutan dari sumbangan fitur (pred_contrib).
    `fitur_df` harus berisi semua kolom `hitung_fitur()`, bukan hanya fitur model: kalimat
    "telat X dari N jatuh tempo terakhir" butuh `jumlah_jt_riwayat` untuk menentukan N.
    """
    kurang = [k for k in KOLOM_ALASAN if k not in fitur_df]
    if kurang:
        raise ValueError(f"alasan() butuh semua kolom hitung_fitur(); kurang: {', '.join(kurang)}")
    sumbangan = kontribusi(bundel, fitur_df)
    fakta = [f for f in FITUR_ALASAN if f in sumbangan.columns]
    label = prediksi(bundel, fitur_df).label_risiko
    hasil = {}
    for i, baris in sumbangan[fakta].iterrows():
        arah = "turun" if label[i] == "rendah" else "naik"
        urut = baris[baris < 0].sort_values() if arah == "turun" else baris[baris > 0].sort_values(ascending=False)
        kalimat = []
        for fitur in urut.index:
            teks = _kalimat(fitur, fitur_df.loc[i], arah)
            if teks:
                kalimat.append(teks)
            if len(kalimat) == maks:
                break
        if not kalimat and pd.isna(fitur_df.at[i, "rasio_telat_anggota"]):
            kalimat = [ANGGOTA_BARU]
        hasil[i] = " · ".join(kalimat)[:200] or ALASAN_KOSONG[arah]
    return pd.Series(hasil, index=fitur_df.index, dtype=object)


def metrik(y, p, ambang=None) -> dict:
    """Ukuran utama: PR-AUC, ROC-AUC, Brier, capture@20%, dan recall/presisi/F1 label tinggi."""
    ambang = ambang or AMBANG
    y, p = np.asarray(y).astype(int), np.asarray(p, dtype=float)
    urut = np.argsort(-p, kind="stable")
    atas = urut[: int(round(len(p) * 0.2))]
    tinggi = p >= ambang["tinggi"]
    rendah = p < ambang["rendah"]
    tp = int((tinggi & (y == 1)).sum())
    recall = tp / max(y.sum(), 1)
    presisi = tp / max(tinggi.sum(), 1)
    return {
        "pr_auc": average_precision_score(y, p), "roc_auc": roc_auc_score(y, p),
        "brier": brier_score_loss(y, p) if p.min() >= 0 and p.max() <= 1 else np.nan,  # skor aturan bukan peluang
        "capture_20": y[atas].sum() / max(y.sum(), 1),
        "recall_tinggi": recall, "presisi_tinggi": presisi,
        "f1_tinggi": 2 * recall * presisi / max(recall + presisi, 1e-12),
        "porsi_tinggi": tinggi.mean(), "porsi_rendah": rendah.mean(),
        "menunggak_di_rendah": y[rendah].mean() if rendah.any() else np.nan,
    }


def susun_tabel(transaksi, pembayaran, anggota, sampai):
    """Unit + fitur seluruh data; kecamatan yang dikenal dipilih dari baris dengan jatuh tempo ≤ sampai."""
    unit = buat_label(transaksi, pembayaran, config.BATAS_DATA)
    riwayat = riwayat_label(transaksi, pembayaran, config.BATAS_DATA)
    fitur = hitung_fitur(unit, transaksi, pembayaran, anggota, riwayat=riwayat)
    latih = unit.jatuh_tempo <= pd.Timestamp(sampai)
    kecamatan = pilih_kecamatan(fitur.kecamatan[latih])
    fitur["kecamatan"] = fitur.kecamatan.where(fitur.kecamatan.isin(kecamatan), GABUNGAN)
    tabel = unit[["kode_gadai", "kode_anggota", "jatuh_tempo", "waktu_prediksi"]].join(fitur)
    tabel["menunggak"] = unit.menunggak
    kategori = {"kecamatan": kecamatan + [GABUNGAN],
                "jenis_barang": sorted(tabel.loc[latih, "jenis_barang"].dropna().unique().tolist())}
    return tabel, kategori


def bangun_model(transaksi, pembayaran, anggota, sampai, setelan=None, n_pohon=None, ambang=None, fitur=None):
    """Melatih model pada jatuh tempo ≤ `sampai` dan mengemasnya menjadi satu bundel untuk API."""
    sampai = pd.Timestamp(sampai)
    tabel, kategori = susun_tabel(transaksi, pembayaran, anggota, sampai)
    latih = tabel[tabel.jatuh_tempo <= sampai]
    fitur = list(fitur or FITUR)
    lgbm = buat_lgbm(setelan, n_pohon).fit(siapkan_x(latih, kategori, fitur), latih.menunggak)
    bundel = {
        "versi": VERSI, "model": lgbm, "fitur": fitur, "kategori": kategori,
        "ambang": dict(ambang or AMBANG), "kalibrator": None,
        "setelan": dict(setelan or SETELAN), "n_pohon": n_pohon or N_POHON,
        "batas_latih": sampai, "jumlah_baris_latih": int(len(latih)),
        "persen_menunggak_latih": float(latih.menunggak.mean()),
        "dilatih_pada": datetime.now().isoformat(timespec="seconds"),
    }
    return bundel, tabel


def simpan(bundel: dict, berkas) -> None:
    joblib.dump(bundel, berkas, compress=3)


def muat(berkas) -> dict:
    return joblib.load(berkas)
