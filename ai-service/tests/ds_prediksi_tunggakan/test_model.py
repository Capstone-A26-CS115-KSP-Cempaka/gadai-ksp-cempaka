"""Tes model prediksi tunggakan (tim DS): berkas model, peluang, label risiko, dan kalimat alasan."""

import numpy as np
import pandas as pd
import pytest

from app.ds_prediksi_tunggakan import config, data, model
from app.ds_prediksi_tunggakan.fitur import FITUR_MODEL

ADA_DATA = (config.DATA_SUMBER / "TransaksiGadai.csv").exists()
SAMPAI = pd.Timestamp("2024-12-31")


@pytest.fixture(scope="module")
def hasil():
    if not ADA_DATA:
        pytest.skip("data seeder tidak tersedia")
    d = data.muat_semua()
    bundel, tabel = model.bangun_model(d["transaksi"], d["pembayaran"], d["anggota"], sampai=SAMPAI)
    return bundel, tabel


def test_label_risiko_menurut_ambang():
    ambang = {"tinggi": 0.3, "rendah": 0.1}
    p = np.array([0.0, 0.099, 0.1, 0.299, 0.3, 1.0])
    assert model.label_risiko(p, ambang).tolist() == ["rendah", "rendah", "sedang", "sedang", "tinggi", "tinggi"]
    assert all(len(x) <= 6 for x in model.LABEL_RISIKO)


def test_isi_bundel(hasil):
    bundel, _ = hasil
    assert bundel["fitur"] == model.FITUR
    assert set(model.FITUR) <= set(FITUR_MODEL)
    assert bundel["versi"] == model.VERSI and len(model.VERSI) <= 20
    assert set(bundel["ambang"]) == {"tinggi", "rendah"}
    assert 0 < bundel["ambang"]["rendah"] < bundel["ambang"]["tinggi"] < 1
    assert "gabungan" in bundel["kategori"]["kecamatan"]
    assert bundel["batas_latih"] == SAMPAI


def test_hanya_dilatih_sampai_batas(hasil):
    bundel, tabel = hasil
    assert bundel["jumlah_baris_latih"] == int((tabel.jatuh_tempo <= SAMPAI).sum())


def test_peluang_dan_label(hasil):
    bundel, tabel = hasil
    keluar = model.prediksi(bundel, tabel.head(500))
    assert keluar.probabilitas_menunggak.between(0, 1).all()
    assert set(keluar.label_risiko) <= set(model.LABEL_RISIKO)
    assert keluar.index.equals(tabel.head(500).index)


def test_simpan_lalu_muat_sama_persis(hasil, tmp_path):
    bundel, tabel = hasil
    berkas = tmp_path / "m.joblib"
    model.simpan(bundel, berkas)
    pd.testing.assert_frame_equal(model.prediksi(model.muat(berkas), tabel.head(300)),
                                  model.prediksi(bundel, tabel.head(300)))


def test_prediksi_dan_latih_ulang_deterministik(hasil):
    bundel, tabel = hasil
    pd.testing.assert_frame_equal(model.prediksi(bundel, tabel.head(300)), model.prediksi(bundel, tabel.head(300)))
    d = data.muat_semua()
    bundel2, _ = model.bangun_model(d["transaksi"], d["pembayaran"], d["anggota"], sampai=SAMPAI)
    pd.testing.assert_frame_equal(model.prediksi(bundel2, tabel.head(300)), model.prediksi(bundel, tabel.head(300)))


def test_kategori_baru_dan_nilai_kosong(hasil):
    bundel, tabel = hasil
    baris = tabel.head(3).copy()
    baris["kecamatan"] = ["Atlantis", "gabungan", None]
    baris["jenis_barang"] = ["Pesawat", "Laptop", None]
    baris[["rasio_telat_anggota", "rasio_telat_terakhir"]] = np.nan
    keluar = model.prediksi(bundel, baris)
    assert keluar.probabilitas_menunggak.notna().all()
    # kecamatan yang tidak dikenal diperlakukan sama dengan "gabungan"
    sama = baris.iloc[[0]].assign(kecamatan="gabungan")
    assert np.isclose(model.prediksi(bundel, baris.iloc[[0]]).probabilitas_menunggak.iloc[0],
                      model.prediksi(bundel, sama).probabilitas_menunggak.iloc[0])


def test_alasan(hasil):
    bundel, tabel = hasil
    contoh = tabel.sample(400, random_state=1)
    alasan = model.alasan(bundel, contoh)
    assert alasan.index.equals(contoh.index)
    assert alasan.map(len).between(1, 200).all()
    kontribusi = model.kontribusi(bundel, contoh)
    for i, teks in alasan.items():
        naik = kontribusi.loc[i][kontribusi.loc[i] > 0]
        if naik.empty:
            assert teks == model.TANPA_ALASAN
    # gadai dengan bunga tertunggak harus menyebut tunggakannya
    tertunggak = tabel[tabel.tertunggak_saat_prediksi >= 2].head(50)
    assert model.alasan(bundel, tertunggak).str.contains("bulan bunga belum dibayar").mean() > 0.9


def test_metrik():
    y = np.array([0, 0, 1, 1, 0, 1, 0, 0, 0, 0])
    p = np.array([0.1, 0.2, 0.9, 0.8, 0.3, 0.4, 0.05, 0.15, 0.25, 0.35])
    m = model.metrik(y, p, {"tinggi": 0.38, "rendah": 0.12})
    assert m["capture_20"] == pytest.approx(2 / 3)    # 2 teratas (20%) menangkap 2 dari 3 yang menunggak
    assert m["recall_tinggi"] == pytest.approx(1.0)
    assert m["presisi_tinggi"] == pytest.approx(1.0)
    assert 0 < m["pr_auc"] <= 1 and 0 < m["roc_auc"] <= 1
