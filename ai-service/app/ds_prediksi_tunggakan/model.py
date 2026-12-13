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

VERSI = "lgbm-2.0"
LABEL_RISIKO = ("tinggi", "sedang", "rendah")
GABUNGAN = "gabungan"
BENIH = 42

# Dipilih pada data validasi 2025 di 03_model.ipynb.
# MD-04: pernah_dilelang dan kecamatan dibuang. pernah_dilelang manfaatnya kecil dan porsinya terus bergeser;
# kecamatan hanya bisa diambil dari teks alamat dan membuangnya tidak menurunkan PR-AUC.
FITUR_DIBUANG_MODEL = ("pernah_dilelang", "kecamatan")
FITUR = [f for f in FITUR_MODEL if f not in FITUR_DIBUANG_MODEL]
# MD-02: terbaik dari 40 kombinasi acak; MD-03: tanpa bobot kelas (peluang sudah terkalibrasi).
SETELAN = {
    "num_leaves": 7, "learning_rate": 0.05, "min_child_samples": 100, "colsample_bytree": 0.6,
    "subsample": 0.7, "subsample_freq": 1, "reg_lambda": 5.0,
}
N_POHON = 162  # berhenti otomatis pada data validasi (9 fitur final)
# MD-05: rendah = di bawah ambang tertinggi yang masih menangkap ≥ 75% tunggakan di validasi (0,1696 → 0,16);
# tinggi = peluang ≥ 75% (keputusan tim 11 Des 2026: label tinggi berarti "hampir pasti telat").
AMBANG = {"tinggi": 0.75, "rendah": 0.16}

# Alasan untuk Pengurus hanya menyebut fakta perilaku bayar (UI tahap 7): fitur lain (barang,
# pinjaman, bulan) tetap dihitung model tetapi terlalu lemah untuk menjelaskan "akan telat atau tidak".
FITUR_ALASAN = ["tertunggak_saat_prediksi", "rasio_telat_anggota", "rasio_telat_terakhir", "gadai_lain_tertunggak"]
MAKS_ALASAN = 2
BATAS_TEPAT_WAKTU = 0.20  # rasio telat ≤ ini boleh disebut "jarang telat" (rata-rata data latih ±21%)
# Kolom di luar fitur model yang dipakai kalimat alasan (lihat `alasan`).
KOLOM_ALASAN = ["jumlah_jt_riwayat"]
# Teks alasan tampil apa adanya di halaman Pemantauan: singkat, satu bentuk untuk satu fakta,
# hitungan "x dari n" (bukan persen), huruf besar hanya di awal kalimat.
ANGGOTA_BARU = "Anggota baru"
ALASAN_KOSONG = {
    "naik": "Riwayat baik, risiko dari pinjaman",  # fakta perilaku tidak menaikkan risiko
    "turun": "Tidak ada tanda risiko",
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


def _awal_besar(teks: str) -> str:
    return teks[:1].upper() + teks[1:]


def _kalimat(fitur, b, arah: str) -> str | None:
    """Satu fakta perilaku bayar, huruf kecil (huruf besar awal dipasang `alasan`).
    arah "naik" = menjelaskan risiko, "turun" = menjelaskan aman. None bila fakta itu tidak layak
    disebut ke arah tersebut. Hitungan "x dari n" = jatuh tempo anggota yang sudah lewat
    (`jumlah_jt_riwayat`); "x dari 6 terakhir" = 6 jatuh tempo terakhirnya."""
    v = b[fitur]
    if fitur == "tertunggak_saat_prediksi":
        if arah == "naik":
            return f"tunggakan {int(v)} bulan" if v > 0 else None
        return "tanpa tunggakan" if v == 0 else None
    if fitur == "rasio_telat_anggota":
        if pd.isna(v):
            return ANGGOTA_BARU.lower() if arah == "naik" else None
        n = int(b["jumlah_jt_riwayat"])
        k = round(v * n)
        if arah == "naik":
            return f"telat {k} dari {n}" if k > 0 else None
        if k == 0:
            return "tidak pernah telat"
        return f"jarang telat ({k} dari {n})" if v <= BATAS_TEPAT_WAKTU else None
    if fitur == "rasio_telat_terakhir":
        # Riwayat ≤ 6 jatuh tempo: "terakhir" = seluruh riwayat, sudah diwakili rasio_telat_anggota.
        if pd.isna(v) or b["jumlah_jt_riwayat"] <= JENDELA_TERAKHIR:
            return None
        k = round(v * JENDELA_TERAKHIR)
        if arah == "naik":
            return f"telat {k} dari {JENDELA_TERAKHIR} terakhir" if k > 0 else None
        if k > 0 or b["rasio_telat_anggota"] == 0:  # "tidak pernah telat" sudah mencakup ini
            return None
        return f"{JENDELA_TERAKHIR} terakhir tepat waktu"
    if fitur == "gadai_lain_tertunggak":
        return f"{int(v)} gadai lain menunggak" if arah == "naik" and v > 0 else None
    return None


def alasan(bundel: dict, fitur_df: pd.DataFrame, maks: int = MAKS_ALASAN, label=None) -> pd.Series:
    """Paling banyak 2 fakta perilaku bayar yang paling menentukan, digabung dengan " · ".

    Arahnya mengikuti label: tinggi/sedang → fakta yang paling MENAIKKAN risiko; rendah → fakta yang
    paling MENURUNKAN risiko (kenapa diperkirakan aman). Urutan dari sumbangan fitur (pred_contrib).
    `fitur_df` harus berisi semua kolom `hitung_fitur()`, bukan hanya fitur model: kalimat
    "telat X dari N" butuh `jumlah_jt_riwayat` untuk menentukan N.
    Contoh: "Tunggakan 3 bulan · telat 8 dari 9", "Tanpa tunggakan · tidak pernah telat".
    """
    kurang = [k for k in KOLOM_ALASAN if k not in fitur_df]
    if kurang:
        raise ValueError(f"alasan() butuh semua kolom hitung_fitur(); kurang: {', '.join(kurang)}")
    sumbangan = kontribusi(bundel, fitur_df)
    fakta = [f for f in FITUR_ALASAN if f in sumbangan.columns]
    # `label` = label_risiko yang sudah dihitung pemanggil (hindari prediksi dua kali).
    if label is None:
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
        hasil[i] = _awal_besar(" · ".join(kalimat)[:200]) or ALASAN_KOSONG[arah]
    return pd.Series(hasil, index=fitur_df.index, dtype=object)


def metrik(y, p, ambang=None) -> dict:
    """Ukuran utama: PR-AUC, ROC-AUC, Brier, capture@20%, recall/presisi/F1 label tinggi, dan
    recall/presisi label tinggi + sedang (semua gadai yang perlu ditindaklanjuti Pengurus)."""
    ambang = ambang or AMBANG
    y, p = np.asarray(y).astype(int), np.asarray(p, dtype=float)
    urut = np.argsort(-p, kind="stable")
    atas = urut[: int(round(len(p) * 0.2))]
    tinggi = p >= ambang["tinggi"]
    rendah = p < ambang["rendah"]
    tp = int((tinggi & (y == 1)).sum())
    recall = tp / max(y.sum(), 1)
    presisi = tp / max(tinggi.sum(), 1)
    tindak = ~rendah  # tinggi + sedang
    return {
        "pr_auc": average_precision_score(y, p), "roc_auc": roc_auc_score(y, p),
        "brier": brier_score_loss(y, p) if p.min() >= 0 and p.max() <= 1 else np.nan,  # skor aturan bukan peluang
        "capture_20": y[atas].sum() / max(y.sum(), 1),
        "recall_tinggi": recall, "presisi_tinggi": presisi,
        "f1_tinggi": 2 * recall * presisi / max(recall + presisi, 1e-12),
        "recall_tinggi_sedang": int((tindak & (y == 1)).sum()) / max(y.sum(), 1),
        "presisi_tinggi_sedang": int((tindak & (y == 1)).sum()) / max(tindak.sum(), 1),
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
    kategori = {k: v for k, v in kategori.items() if k in fitur}  # hanya kategori yang dipakai model
    bundel = {
        "versi": VERSI, "model": lgbm, "fitur": fitur, "kategori": kategori,
        "ambang": dict(ambang or AMBANG),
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
