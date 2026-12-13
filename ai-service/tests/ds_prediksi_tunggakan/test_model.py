"""Tes model prediksi tunggakan (tim DS): berkas model, peluang, label risiko, dan kalimat alasan."""

import numpy as np
import pandas as pd
import pytest

from app.ds_prediksi_tunggakan import config, data, model
from app.ds_prediksi_tunggakan.config import AI_SERVICE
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


def test_pilihan_model_v2():
    # MD-04: 9 fitur, tanpa pernah_dilelang dan kecamatan; MD-05: tinggi ≥ 0,75, sedang ≥ 0,16
    assert model.VERSI == "lgbm-2.0"
    assert model.FITUR == [f for f in FITUR_MODEL if f not in ("pernah_dilelang", "kecamatan")]
    assert len(model.FITUR) == 9 and model.N_POHON == 162
    assert model.AMBANG == {"tinggi": 0.75, "rendah": 0.16}
    p = [0.0, 0.1599, 0.16, 0.7499, 0.75, 1.0]
    assert model.label_risiko(p).tolist() == ["rendah", "rendah", "sedang", "sedang", "tinggi", "tinggi"]


@pytest.mark.parametrize("nama, batas", [
    ("ds_prediksi_tunggakan_v2.joblib", "2025-12-31"),
    ("ds_prediksi_tunggakan_v2_produksi.joblib", "2026-10-31"),
])
def test_berkas_model_sesuai_kode(nama, batas):
    # berkas yang basi (dibuat dengan fitur/ambang/setelan lama) langsung ketahuan
    berkas = AI_SERVICE / "models" / nama
    assert berkas.exists(), f"{nama} belum dibuat: jalankan scripts/ds_prediksi_tunggakan_latih.py"
    b = model.muat(berkas)
    assert (b["versi"], b["fitur"], b["ambang"]) == (model.VERSI, model.FITUR, model.AMBANG)
    assert (b["setelan"], b["n_pohon"]) == (model.SETELAN, model.N_POHON)
    assert set(b["kategori"]) == {"jenis_barang"}
    assert b["batas_latih"] == pd.Timestamp(batas)


def test_isi_bundel(hasil):
    bundel, _ = hasil
    assert bundel["fitur"] == model.FITUR
    assert set(model.FITUR) <= set(FITUR_MODEL)
    assert bundel["versi"] == model.VERSI and len(model.VERSI) <= 20
    assert set(bundel["ambang"]) == {"tinggi", "rendah"}
    assert 0 < bundel["ambang"]["rendah"] < bundel["ambang"]["tinggi"] < 1
    assert set(bundel["kategori"]) == {"jenis_barang"}  # hanya kategori yang dipakai model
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
    baris["jenis_barang"] = ["Pesawat", "Laptop", None]
    baris[["rasio_telat_anggota", "rasio_telat_terakhir"]] = np.nan
    keluar = model.prediksi(bundel, baris)
    assert keluar.probabilitas_menunggak.notna().all()
    # kecamatan tidak dipakai model: nilainya apa pun (atau kolomnya tidak ada) tidak mengubah peluang
    lain = baris.assign(kecamatan=["Atlantis", None, "gabungan"])
    pd.testing.assert_frame_equal(model.prediksi(bundel, lain), keluar)
    pd.testing.assert_frame_equal(model.prediksi(bundel, baris.drop(columns="kecamatan")), keluar)


# Alasan hanya boleh menyebut fakta perilaku bayar (bukan wilayah, barang, pinjaman, atau bulan).
LEMAH = r"barang jaminan|anggota wilayah|pinjaman (?:Rp|disetujui)|jatuh tempo bulan|jatuh tempo ke-"
NAIK = r"^(?:Tunggakan \d+ bulan|Telat \d+ dari \d+|\d+ gadai lain menunggak|Anggota baru|Riwayat baik, risiko dari pinjaman)"
TURUN = r"^(?:Tanpa tunggakan|Tidak pernah telat|Jarang telat \(\d+ dari \d+\)|6 terakhir tepat waktu|Anggota baru|Tidak ada tanda risiko)"
# Satu fakta = satu bentuk; fakta kedua ditulis huruf kecil setelah " · ".
FAKTA = (r"(?:tunggakan \d+ bulan|telat \d+ dari \d+(?: terakhir)?|\d+ gadai lain menunggak|anggota baru|tanpa tunggakan"
         r"|tidak pernah telat|jarang telat \(\d+ dari \d+\)|6 terakhir tepat waktu)")


def test_alasan_singkat_dan_hanya_perilaku_bayar(hasil):
    bundel, tabel = hasil
    contoh = tabel.sample(600, random_state=1)
    alasan = model.alasan(bundel, contoh)
    label = model.prediksi(bundel, contoh).label_risiko
    assert alasan.index.equals(contoh.index)
    assert alasan.map(len).between(1, 60).all()
    assert (alasan.str.count(" · ") <= model.MAKS_ALASAN - 1).all()
    assert not alasan.str.contains(LEMAH).any()
    assert not alasan.str.contains("%").any()  # hitungan, bukan persen
    # semua kalimat memakai kosakata tetap (atau kalimat cadangan)
    cadangan = alasan.isin(model.ALASAN_KOSONG.values())
    bentuk = alasan[~cadangan].str.lower().str.fullmatch(rf"{FAKTA}(?: · {FAKTA})?")
    assert bentuk.all(), alasan[~cadangan][~bentuk].head().tolist()
    # arah alasan mengikuti label: berisiko → kenapa berisiko; rendah → kenapa aman
    naik, turun = alasan[label != "rendah"], alasan[label == "rendah"]
    assert len(naik) > 50 and len(turun) > 50
    assert naik.str.contains(NAIK).all()
    assert turun.str.contains(TURUN).all()
    assert not turun.str.contains(r"Tunggakan \d|^Telat|telat \d+ dari|gadai lain").any()
    # gadai dengan bunga tertunggak harus menyebut tunggakannya
    tertunggak = tabel[tabel.tertunggak_saat_prediksi >= 2].head(50)
    assert model.alasan(bundel, tertunggak).str.contains(r"Tunggakan \d+ bulan").mean() > 0.9
    # riwayat ≤ 6 jatuh tempo: "… terakhir" tidak disebut (sama dengan seluruh riwayat)
    pendek = contoh.jumlah_jt_riwayat <= 6
    assert not alasan[pendek].str.contains("terakhir").any()


def test_alasan_menolak_kolom_kurang(hasil):
    # hanya fitur model → N di "telat X dari N" tidak bisa dihitung; harus gagal jelas, bukan menebak 6
    bundel, tabel = hasil
    with pytest.raises(ValueError, match="jumlah_jt_riwayat"):
        model.alasan(bundel, tabel[bundel["fitur"]].head(5))


@pytest.mark.parametrize("fitur, nilai, arah, harap", [
    ("tertunggak_saat_prediksi", {"tertunggak_saat_prediksi": 2}, "naik", "tunggakan 2 bulan"),
    ("tertunggak_saat_prediksi", {"tertunggak_saat_prediksi": 0}, "naik", None),
    ("tertunggak_saat_prediksi", {"tertunggak_saat_prediksi": 0}, "turun", "tanpa tunggakan"),
    ("rasio_telat_anggota", {"rasio_telat_anggota": 8 / 9, "jumlah_jt_riwayat": 9}, "naik", "telat 8 dari 9"),
    ("rasio_telat_anggota", {"rasio_telat_anggota": 0.3, "jumlah_jt_riwayat": 10}, "naik", "telat 3 dari 10"),
    ("rasio_telat_anggota", {"rasio_telat_anggota": 0.0, "jumlah_jt_riwayat": 5}, "naik", None),
    ("rasio_telat_anggota", {"rasio_telat_anggota": float("nan"), "jumlah_jt_riwayat": 0}, "naik", "anggota baru"),
    ("rasio_telat_anggota", {"rasio_telat_anggota": float("nan"), "jumlah_jt_riwayat": 0}, "turun", None),
    ("rasio_telat_anggota", {"rasio_telat_anggota": 2 / 14, "jumlah_jt_riwayat": 14}, "turun", "jarang telat (2 dari 14)"),
    ("rasio_telat_anggota", {"rasio_telat_anggota": 0.0, "jumlah_jt_riwayat": 11}, "turun", "tidak pernah telat"),
    ("rasio_telat_anggota", {"rasio_telat_anggota": 0.4, "jumlah_jt_riwayat": 10}, "turun", None),  # 40% bukan alasan aman
    ("rasio_telat_terakhir", {"rasio_telat_terakhir": 0.5, "jumlah_jt_riwayat": 20, "rasio_telat_anggota": 0.3},
     "naik", "telat 3 dari 6 terakhir"),
    ("rasio_telat_terakhir", {"rasio_telat_terakhir": 0.0, "jumlah_jt_riwayat": 20, "rasio_telat_anggota": 0.1},
     "turun", "6 terakhir tepat waktu"),
    ("rasio_telat_terakhir", {"rasio_telat_terakhir": 0.0, "jumlah_jt_riwayat": 9, "rasio_telat_anggota": 0.0},
     "turun", None),  # "tidak pernah telat" sudah disebut lewat rasio_telat_anggota
    # riwayat ≤ 6: jendela "terakhir" = seluruh riwayat → tidak disebut dua kali
    ("rasio_telat_terakhir", {"rasio_telat_terakhir": 1 / 3, "jumlah_jt_riwayat": 3, "rasio_telat_anggota": 1 / 3},
     "naik", None),
    ("rasio_telat_terakhir", {"rasio_telat_terakhir": 0.5, "jumlah_jt_riwayat": 6, "rasio_telat_anggota": 0.5},
     "naik", None),
    ("rasio_telat_terakhir", {"rasio_telat_terakhir": 0.0, "jumlah_jt_riwayat": 1, "rasio_telat_anggota": 0.0},
     "turun", None),
    ("rasio_telat_terakhir", {"rasio_telat_terakhir": float("nan"), "jumlah_jt_riwayat": 0,
                              "rasio_telat_anggota": float("nan")}, "naik", None),
    ("gadai_lain_tertunggak", {"gadai_lain_tertunggak": 2}, "naik", "2 gadai lain menunggak"),
    ("gadai_lain_tertunggak", {"gadai_lain_tertunggak": 1}, "turun", None),
    ("kecamatan", {"kecamatan": "Wungu"}, "naik", None),
    ("jenis_barang", {"jenis_barang": "Motor"}, "turun", None),
])
def test_kalimat_alasan(fitur, nilai, arah, harap):
    assert model._kalimat(fitur, pd.Series(nilai), arah) == harap


def test_metrik():
    y = np.array([0, 0, 1, 1, 0, 1, 0, 0, 0, 0])
    p = np.array([0.1, 0.2, 0.9, 0.8, 0.3, 0.4, 0.05, 0.15, 0.25, 0.35])
    m = model.metrik(y, p, {"tinggi": 0.38, "rendah": 0.12})
    assert m["capture_20"] == pytest.approx(2 / 3)    # 2 teratas (20%) menangkap 2 dari 3 yang menunggak
    assert m["recall_tinggi"] == pytest.approx(1.0)
    assert m["presisi_tinggi"] == pytest.approx(1.0)
    # tinggi + sedang = peluang ≥ 0,12: 8 gadai, ketiga yang menunggak tertangkap
    assert m["recall_tinggi_sedang"] == pytest.approx(1.0)
    assert m["presisi_tinggi_sedang"] == pytest.approx(3 / 8)
    assert 0 < m["pr_auc"] <= 1 and 0 < m["roc_auc"] <= 1
