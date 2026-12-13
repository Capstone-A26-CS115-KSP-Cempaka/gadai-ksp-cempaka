"""Tes API prediksi tunggakan (tim DS): POST /api/v1/prediction/next-action.

Tes utama: untuk anggota dan waktu yang sama, jawaban API (data mentah satu anggota lewat JSON)
harus sama persis dengan jalur latih (model.susun_tabel dari data penuh): jatuh tempo, peluang,
label, dan alasan. Dengan begitu API dan model yang dinilai di 04_evaluasi memang satu model.
"""

import sys
import time
import types
from datetime import timedelta, timezone

import numpy as np
import pandas as pd
import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.ds_prediksi_tunggakan import config, data, layanan
from app.ds_prediksi_tunggakan import model as M
from app.ds_prediksi_tunggakan.api import router
from app.ds_prediksi_tunggakan.label import buat_label

ALAMAT = "/api/v1/prediction/next-action"
ADA_DATA = (config.DATA_SUMBER / "TransaksiGadai.csv").exists()
ADA_MODEL = layanan.BERKAS_MODEL.exists()
WIB = timezone(timedelta(hours=7))


@pytest.fixture(scope="module")
def klien():
    if not ADA_MODEL:
        pytest.skip("berkas model produksi tidak tersedia")
    app = FastAPI()
    app.include_router(router)
    return TestClient(app)


# ---------- kasus kecil buatan tangan ----------

def gadai(kode, tanggal, tebus=None, lelang=None, jenis="Motor", diminta=5_000_000, disetujui=4_500_000,
          maks=5_200_000):
    return {"kode": kode, "tanggal_gadai": tanggal, "tanggal_tebus": tebus, "tanggal_lelang": lelang,
            "jenis_barang": jenis, "pinjaman_diminta": diminta, "pinjaman_disetujui": disetujui,
            "pinjaman_maks_acuan": maks}


def permintaan(gadai_list, pembayaran=(), waktu=None, target=None):
    isi = {"anggota": {"kode": "AG-9001", "tanggal_daftar": "2025-06-01T09:00:00+07:00"},
           "gadai": list(gadai_list), "pembayaran": list(pembayaran)}
    if waktu:
        isi["waktu_prediksi"] = waktu
    if target is not None:
        isi["target"] = target
    return isi


def bayar(kode, tanggal, sampai):
    return {"kode_gadai": kode, "tanggal_bayar": tanggal, "bulan_sampai": sampai}


def kirim(klien, isi, status=200):
    r = klien.post(ALAMAT, json=isi)
    assert r.status_code == status, r.text
    return r.json()


def test_gadai_baru_anggota_tanpa_riwayat(klien):
    j = kirim(klien, permintaan([gadai("GD-1", "2026-01-10T09:00:00+07:00")], waktu="2026-01-10T09:00:00+07:00"))
    assert j["versi_model"] == M.VERSI
    (h,) = j["prediksi"]
    assert (h["kode"], h["bulan_ke"], h["periode"], h["jatuh_tempo_target"]) == ("GD-1", 1, "2026-01-10", "2026-02-10")
    assert 0 < h["probabilitas_menunggak"] < 1
    assert h["probabilitas_menunggak"] == round(h["probabilitas_menunggak"], 3)
    assert h["label_risiko"] == M.label_risiko([h["probabilitas_menunggak"]])[0]
    assert 1 <= len(h["alasan"]) <= 200


def test_target_pindah_bila_bunga_sudah_dibayar_lebih_awal(klien):
    # bunga bulan 1–2 dibayar 20 Jan → yang diprediksi jatuh tempo ke-3 (10 Apr), periode mulai 11 Mar
    j = kirim(klien, permintaan([gadai("GD-1", "2026-01-10T09:00:00+07:00")],
                                [bayar("GD-1", "2026-01-20T10:00:00+07:00", 2)], waktu="2026-01-25T08:00:00+07:00"))
    (h,) = j["prediksi"]
    assert (h["bulan_ke"], h["periode"], h["jatuh_tempo_target"]) == (3, "2026-03-11", "2026-04-10")


def test_jatuh_tempo_lewat_tanpa_bayar_dan_akhir_bulan(klien):
    g = [gadai("GD-1", "2026-01-31T09:00:00+07:00")]
    # 28 Feb masih hari jatuh tempo ke-1 → belum lewat
    (h,) = kirim(klien, permintaan(g, waktu="2026-02-28T20:00:00+07:00"))["prediksi"]
    assert (h["bulan_ke"], h["jatuh_tempo_target"]) == (1, "2026-02-28")
    # 1 Mar: jatuh tempo ke-1 lewat tanpa bayar → ke-2 (31 Mar), 1 bulan tertunggak disebut di alasan
    (h,) = kirim(klien, permintaan(g, waktu="2026-03-01T00:00:00+07:00"))["prediksi"]
    assert (h["bulan_ke"], h["periode"], h["jatuh_tempo_target"]) == (2, "2026-03-01", "2026-03-31")
    assert h["alasan"].startswith("Tunggakan 1 bulan")
    assert h["label_risiko"] == "tinggi"


def test_tanpa_target_hanya_gadai_aktif(klien):
    g = [gadai("GD-1", "2025-03-01T09:00:00+07:00", tebus="2025-05-01T10:00:00+07:00"),
         gadai("GD-2", "2025-04-01T09:00:00+07:00", lelang="2025-09-15T10:00:00+07:00"),
         gadai("GD-3", "2026-01-05T09:00:00+07:00"),
         gadai("GD-4", "2026-03-01T09:00:00+07:00")]  # sesudah waktu prediksi
    j = kirim(klien, permintaan(g, waktu="2026-02-01T09:00:00+07:00"))
    assert [h["kode"] for h in j["prediksi"]] == ["GD-3"]


def test_tidak_ada_gadai_aktif(klien):
    g = [gadai("GD-1", "2025-03-01T09:00:00+07:00", tebus="2025-05-01T10:00:00+07:00")]
    assert kirim(klien, permintaan(g, waktu="2026-02-01T09:00:00+07:00"))["prediksi"] == []


def test_zona_waktu_setara(klien):
    # 31 Jan 18.00 UTC = 1 Feb 01.00 WIB; tanpa zona dianggap WIB
    g_wib = [gadai("GD-1", "2026-01-01T09:00:00+07:00")]
    g_utc = [gadai("GD-1", "2026-01-01T02:00:00Z")]
    a = kirim(klien, permintaan(g_wib, waktu="2026-02-02T01:00:00+07:00"))
    b = kirim(klien, permintaan(g_utc, waktu="2026-02-01T18:00:00Z"))
    c = kirim(klien, permintaan(g_wib, waktu="2026-02-02T01:00:00"))
    assert a["prediksi"] == b["prediksi"] == c["prediksi"]
    assert a["prediksi"][0]["bulan_ke"] == 2
    assert a["waktu_prediksi"].endswith("+07:00")


def test_jenis_barang_asing_tetap_diprediksi(klien):
    j = kirim(klien, permintaan([gadai("GD-1", "2026-01-10T09:00:00+07:00", jenis="Kamera")],
                                waktu="2026-01-12T09:00:00+07:00"))
    (h,) = j["prediksi"]
    assert "Kamera" not in h["alasan"]


def test_kecamatan_dari_backend_lama_diabaikan(klien):
    # sejak v2 model tidak memakai kecamatan; backend lama yang masih mengirimnya tidak boleh gagal atau berbeda
    isi = permintaan([gadai("GD-1", "2026-01-10T09:00:00+07:00")], waktu="2026-01-12T09:00:00+07:00")
    lama = {**isi, "anggota": {**isi["anggota"], "kecamatan": "Kecamatan Baru"}}
    assert kirim(klien, lama) == kirim(klien, isi)


@pytest.mark.parametrize("isi, pesan", [
    (permintaan([gadai("GD-1", "2026-01-01T09:00:00+07:00")], target=["GD-9"]), "target tidak ada"),
    (permintaan([gadai("GD-1", "2026-01-01T09:00:00+07:00")], [bayar("GD-9", "2026-01-05T09:00:00+07:00", 1)]),
     "pembayaran untuk gadai yang tidak dikirim"),
    (permintaan([gadai("GD-1", "2026-01-01T09:00:00+07:00")] * 2), "dobel"),
    (permintaan([]), "at least 1"),
    (permintaan([gadai("GD-1", "2026-01-01T09:00:00+07:00", disetujui=0)]), "greater than 0"),
    (permintaan([gadai("GD-1", "2026-01-01T09:00:00+07:00")], [bayar("GD-1", "2026-01-05T09:00:00+07:00", 0)]),
     "greater than or equal to 1"),
])
def test_data_tidak_valid_422(klien, isi, pesan):
    r = klien.post(ALAMAT, json=isi)
    assert r.status_code == 422
    assert pesan in r.text


def test_target_belum_mulai_atau_selesai_dilewati(klien):
    # satu gadai bermasalah tidak boleh menggagalkan gadai lain milik anggota yang sama
    isi = permintaan([
        gadai("GD-1", "2025-10-01T09:00:00+07:00"),
        gadai("GD-2", "2025-03-01T09:00:00+07:00", tebus="2025-05-01T10:00:00+07:00"),  # sudah ditebus
        gadai("GD-3", "2026-03-01T09:00:00+07:00"),  # belum dimulai (mis. jam koreksi di masa depan)
    ], waktu="2026-01-01T00:00:00+07:00", target=["GD-1", "GD-2", "GD-3"])
    assert [h["kode"] for h in kirim(klien, isi)["prediksi"]] == ["GD-1"]
    hanya_bermasalah = {**isi, "target": ["GD-2", "GD-3"]}
    assert kirim(klien, hanya_bermasalah)["prediksi"] == []


def test_data_yang_tidak_dipakai_model_boleh_kosong(klien):
    isi = permintaan([gadai("GD-1", "2026-01-10T09:00:00+07:00")], waktu="2026-01-12T09:00:00+07:00")
    tanpa = {**isi, "anggota": {"kode": isi["anggota"]["kode"]},
             "gadai": [{k: v for k, v in g.items() if k != "pinjaman_maks_acuan"} for g in isi["gadai"]]}
    assert kirim(klien, tanpa) == kirim(klien, isi)


def test_model_tidak_ada_503(klien, monkeypatch, tmp_path):
    monkeypatch.setattr(layanan, "BERKAS_MODEL", tmp_path / "tidak_ada.joblib")
    r = klien.post(ALAMAT, json=permintaan([gadai("GD-1", "2026-01-01T09:00:00+07:00")]))
    assert r.status_code == 503
    assert "tidak bisa dimuat" in r.json()["detail"]


# ---------- terpasang di main.py dengan X-API-Key ----------

def test_terpasang_di_main_dengan_kunci_api(monkeypatch):
    if not ADA_MODEL:
        pytest.skip("berkas model produksi tidak tersedia")
    # asisten (FAISS, Gemini) diganti tiruan agar main.py bisa dimuat tanpa pustaka dan kunci asisten
    tiruan = types.ModuleType("app.chatbot")
    tiruan.KSPAssistant = type("KSPAssistant", (), {"embedding_mode": "tiruan", "knowledge_chunks": []})
    monkeypatch.setitem(sys.modules, "app.chatbot", tiruan)
    monkeypatch.delitem(sys.modules, "app.main", raising=False)
    import app.main as main

    monkeypatch.setattr(main, "INTERNAL_API_KEY", "rahasia-uji")
    klien = TestClient(main.app)
    isi = permintaan([gadai("GD-1", "2026-01-10T09:00:00+07:00")], waktu="2026-01-10T09:00:00+07:00")
    assert klien.post(ALAMAT, json=isi).status_code == 401
    assert klien.post(ALAMAT, json=isi, headers={"X-API-Key": "salah"}).status_code == 401
    assert klien.post(ALAMAT, json=isi, headers={"X-API-Key": "rahasia-uji"}).status_code == 200


# ---------- sama dengan jalur latih (data penuh) ----------

@pytest.fixture(scope="module")
def penuh():
    if not (ADA_DATA and ADA_MODEL):
        pytest.skip("data seeder atau berkas model tidak tersedia")
    d = data.muat_semua()
    bundel = layanan.bundel_model()
    tabel, _ = M.susun_tabel(d["transaksi"], d["pembayaran"], d["anggota"], sampai=bundel["batas_latih"])
    unit = buat_label(d["transaksi"], d["pembayaran"], config.BATAS_DATA)
    assert unit.kode_gadai.equals(tabel.kode_gadai)  # indeks tabel = indeks unit
    return d, bundel, tabel, unit


def _iso_utc(x):
    """Jam WIB tanpa zona → teks ISO UTC ("Z"), seperti yang dikirim backend dari Prisma."""
    if pd.isna(x):
        return None
    return x.tz_localize("Asia/Jakarta").tz_convert("UTC").strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"


def permintaan_anggota(d, kode_anggota, waktu, target):
    """Semua data anggota apa adanya (termasuk yang terjadi sesudah waktu prediksi)."""
    t = d["transaksi"][d["transaksi"].kode_anggota == kode_anggota]
    p = d["pembayaran"][d["pembayaran"].kode_gadai.isin(t.kode)]
    a = d["anggota"][d["anggota"].kode_anggota == kode_anggota].iloc[0]
    return {
        "waktu_prediksi": _iso_utc(waktu),
        "anggota": {"kode": kode_anggota, "tanggal_daftar": _iso_utc(a.tanggal_daftar)},
        "gadai": [{"kode": r.kode, "tanggal_gadai": _iso_utc(r.tanggal_gadai), "tanggal_tebus": _iso_utc(r.tanggal_tebus),
                   "tanggal_lelang": _iso_utc(r.tanggal_lelang), "jenis_barang": r.jenis_barang,
                   "pinjaman_diminta": int(r.pinjaman_diminta), "pinjaman_disetujui": int(r.pinjaman_disetujui),
                   "pinjaman_maks_acuan": int(r.pinjaman_maks_acuan)} for r in t.itertuples()],
        "pembayaran": [{"kode_gadai": r.kode_gadai, "tanggal_bayar": _iso_utc(r.tanggal_bayar),
                        "bulan_sampai": int(r.bulan_sampai)} for r in p.itertuples()],
        "target": [target],
    }


def test_sama_dengan_jalur_latih(klien, penuh):
    d, bundel, tabel, unit = penuh
    # baris yang bunganya belum lunas saat prediksi (yang sudah lunas → API memprediksi bulan berikutnya)
    calon = tabel[~unit.sudah_lunas_saat_prediksi.astype(bool)]
    acak = np.random.default_rng(11)
    kelompok = [calon[calon.bulan_ke == 1], calon[calon.tertunggak_saat_prediksi > 0],
                calon[calon.gadai_lain_tertunggak > 0], calon[calon.rasio_telat_anggota.isna()],
                calon[calon.jatuh_tempo >= config.AWAL_UJI], calon]
    indeks = sorted({i for k in kelompok for i in acak.choice(k.index, size=min(12, len(k)), replace=False)})
    harap_p = M.prediksi(bundel, tabel.loc[indeks])
    harap_alasan = M.alasan(bundel, tabel.loc[indeks])

    beda = []
    for i in indeks:
        b = tabel.loc[i]
        (h,) = kirim(klien, permintaan_anggota(d, b.kode_anggota, b.waktu_prediksi, b.kode_gadai))["prediksi"]
        harap = {"bulan_ke": int(b.bulan_ke), "periode": str(b.waktu_prediksi.date()),
                 "jatuh_tempo_target": str(b.jatuh_tempo.date()),
                 "probabilitas_menunggak": float(harap_p.probabilitas_menunggak[i]),
                 "label_risiko": harap_p.label_risiko[i], "alasan": harap_alasan[i]}
        for kolom, nilai in harap.items():
            if h[kolom] != nilai:
                beda.append((b.kode_gadai, b.bulan_ke, kolom, h[kolom], nilai))
    assert len(indeks) >= 50
    assert not beda, f"API berbeda dengan jalur latih: {beda[:10]}"


def test_cepat_untuk_anggota_dengan_gadai_terbanyak(klien, penuh):
    d, _, _, _ = penuh
    aktif = d["transaksi"][d["transaksi"].tanggal_tebus.isna() & d["transaksi"].tanggal_lelang.isna()]
    terbanyak = d["transaksi"][d["transaksi"].kode_anggota.isin(aktif.kode_anggota)].kode_anggota.value_counts().index[0]
    isi = permintaan_anggota(d, terbanyak, config.BATAS_DATA, None)
    del isi["target"]
    mulai = time.perf_counter()
    j = kirim(klien, isi)
    assert time.perf_counter() - mulai < 3  # batas waktu backend 8 detik (NFR-09)
    assert len(j["prediksi"]) == aktif.kode_anggota.eq(terbanyak).sum()
