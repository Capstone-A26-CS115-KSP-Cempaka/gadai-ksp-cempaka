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
from .fitur import FITUR_KATEGORI, FITUR_MODEL, hitung_fitur, pilih_kecamatan, riwayat_label
from .label import buat_label

VERSI = "lgbm-1.0"
LABEL_RISIKO = ("tinggi", "sedang", "rendah")
TANPA_ALASAN = "tidak ada faktor yang menaikkan risiko"
GABUNGAN = "gabungan"
BENIH = 42

# Dipilih pada data validasi 2025 di 03_model.ipynb.
# MD-04: pernah_dilelang dibuang (menaikkan PR-AUC hanya 0,002, porsinya bergeser 19% → 37% di data uji).
FITUR = [f for f in FITUR_MODEL if f != "pernah_dilelang"]
# MD-02: terbaik dari 40 kombinasi acak; MD-03: tanpa bobot kelas (peluang sudah terkalibrasi).
SETELAN = {
    "num_leaves": 7, "learning_rate": 0.05, "min_child_samples": 100, "colsample_bytree": 0.6,
    "subsample": 0.7, "subsample_freq": 1, "reg_lambda": 5.0,
}
N_POHON = 227  # berhenti otomatis pada data validasi
# MD-05: tinggi = recall ≥ 75% di validasi (pilihan a); rendah = di bawah setengah rata-rata tunggakan.
AMBANG = {"tinggi": 0.17, "rendah": 0.10}

BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober",
         "November", "Desember"]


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
    ambang = ambang or AMBANG
    p = np.asarray(peluang, dtype=float)
    return np.select([p >= ambang["tinggi"], p >= ambang["rendah"]], ["tinggi", "sedang"], "rendah")


def peluang(bundel: dict, fitur_df: pd.DataFrame) -> np.ndarray:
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


def _rupiah(x):
    if x >= 1e6:
        return "Rp" + f"{x / 1e6:,.1f}".replace(".", ",") + " juta"
    return f"Rp{round(x / 1e3):,d} ribu".replace(",", ".")


def _kalimat(fitur, b) -> str | None:
    """Kalimat untuk Pengurus dari nilai satu fitur; None bila tidak layak disebut sebagai alasan."""
    v = b[fitur]
    if fitur == "tertunggak_saat_prediksi":
        return f"{int(v)} bulan bunga belum dibayar" if v > 0 else None
    if fitur == "bulan_ke":
        return "jatuh tempo pertama gadai" if v == 1 else f"jatuh tempo ke-{int(v)}"
    if fitur == "rasio_telat_anggota":
        return "anggota belum punya riwayat bayar" if pd.isna(v) else f"telat {round(v * 100)}% dari jatuh tempo sebelumnya"
    if fitur == "rasio_telat_terakhir":
        if pd.isna(v) or v == 0:
            return None
        n = int(min(6, b.get("jumlah_jt_riwayat", 6)))
        return f"telat {round(v * n)} dari {n} jatuh tempo terakhir"
    if fitur == "pernah_dilelang":
        return "pernah ada barang yang dilelang" if v == 1 else None
    if fitur == "gadai_lain_tertunggak":
        return f"{int(v)} gadai lain sedang menunggak" if v > 0 else None
    if fitur == "kecamatan":
        return None if pd.isna(v) or v == GABUNGAN else f"anggota wilayah {v}"
    if fitur == "jenis_barang":
        return None if pd.isna(v) else f"barang jaminan {v}"
    if fitur == "rasio_disetujui":
        return f"pinjaman disetujui {round(v * 100)}% dari yang diminta"
    if fitur == "log_pinjaman":
        return f"pinjaman {_rupiah(float(np.exp(v)))}"
    if fitur == "bulan_jatuh_tempo":
        return f"jatuh tempo bulan {BULAN[int(v) - 1]}"
    return None


def alasan(bundel: dict, fitur_df: pd.DataFrame, maks: int = 3) -> pd.Series:
    """1–3 alasan terbesar yang menaikkan risiko, digabung dengan " · " (maks. 200 karakter)."""
    sumbangan = kontribusi(bundel, fitur_df)
    hasil = {}
    for i, baris in sumbangan.iterrows():
        kalimat = []
        for fitur in baris[baris > 0].sort_values(ascending=False).index:
            teks = _kalimat(fitur, fitur_df.loc[i])
            if teks:
                kalimat.append(teks)
            if len(kalimat) == maks:
                break
        teks = " · ".join(kalimat) or TANPA_ALASAN
        while len(teks) > 200:
            kalimat.pop()
            teks = " · ".join(kalimat)
        hasil[i] = teks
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
