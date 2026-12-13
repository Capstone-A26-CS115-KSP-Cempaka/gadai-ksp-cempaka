"""Tes kebocoran fitur prediksi tunggakan (tim DS).

Setiap fitur hanya boleh memakai data sebelum `waktu_prediksi`. Tes utama: data dipotong sampai
waktu prediksi (gadai, pembayaran, tebus, dan lelang sesudahnya dihapus) dan hanya berisi satu
anggota, seperti yang nanti dikirim backend ke API. Fiturnya harus sama persis dengan hasil
perhitungan sekaligus dari data penuh.
"""

import numpy as np
import pandas as pd
import pytest

from app.ds_prediksi_tunggakan import config, data
from app.ds_prediksi_tunggakan.data import KOLOM_TERLARANG
from app.ds_prediksi_tunggakan.fitur import (
    DAFTAR_FITUR,
    FITUR_KATEGORI,
    FITUR_MODEL,
    hitung_fitur,
    pilih_kecamatan,
)
from app.ds_prediksi_tunggakan.label import buat_label

T = pd.Timestamp


# ---------- kasus kecil buatan tangan ----------

def gadai(kode, tanggal, anggota="AG-1", tebus=None, lelang=None, jenis="Laptop",
          diminta=1_000_000, disetujui=1_000_000, maks=1_250_000):
    return {
        "kode": kode, "kode_anggota": anggota, "jenis_barang": jenis, "pinjaman_diminta": diminta,
        "pinjaman_disetujui": disetujui, "pinjaman_maks_acuan": maks, "tanggal_gadai": T(tanggal),
        "tanggal_tebus": T(tebus) if tebus else pd.NaT, "tanggal_lelang": T(lelang) if lelang else pd.NaT,
    }


def bayar(kode, tanggal, dari, sampai):
    return {"kode_gadai": kode, "tanggal_bayar": T(tanggal), "bulan_dari": dari, "bulan_sampai": sampai}


ANGGOTA = pd.DataFrame([{"kode_anggota": "AG-1", "tanggal_daftar": T("2020-01-01"), "kecamatan": "Kare",
                         "kabupaten": "Madiun"}])
KOLOM_BAYAR = ["kode_gadai", "tanggal_bayar", "bulan_dari", "bulan_sampai"]


def fitur_kecil(transaksi, pembayaran, batas="2024-12-31 23:59:59"):
    t = pd.DataFrame(transaksi)
    b = pd.DataFrame(pembayaran, columns=KOLOM_BAYAR)
    unit = buat_label(t, b, T(batas))
    f = hitung_fitur(unit, t, b, ANGGOTA)
    return unit[["kode_gadai"]].join(f)


def test_anggota_tanpa_riwayat():
    hasil = fitur_kecil([gadai("GD-1", "2024-01-10 09:00")], [], batas="2024-02-29 23:59:59")
    b1 = hasil.iloc[0]
    assert b1.jumlah_jt_riwayat == 0
    assert np.isnan(b1.rasio_telat_anggota)
    assert np.isnan(b1.menunggak_bulan_lalu)
    assert b1.tertunggak_saat_prediksi == 0
    assert b1.jatuh_tempo_pertama == 1
    assert b1.gadai_aktif_lain == 0


def test_dua_bulan_tertunggak_dan_bulan_lalu():
    # tidak bayar sama sekali: saat prediksi bulan ke-3, bulan 1 dan 2 sudah lewat tanpa dibayar
    hasil = fitur_kecil([gadai("GD-1", "2024-01-10 09:00")], [], batas="2024-04-30 23:59:59").set_index("bulan_ke")
    assert hasil.loc[3, "tertunggak_saat_prediksi"] == 2
    assert hasil.loc[3, "menunggak_bulan_lalu"] == 1
    assert hasil.loc[3, "jumlah_jt_riwayat"] == 2
    assert hasil.loc[3, "rasio_telat_anggota"] == 1.0
    # label baris itu sendiri tidak ikut: bulan ke-2 hanya melihat bulan ke-1
    assert hasil.loc[2, "jumlah_jt_riwayat"] == 1


def test_pembayaran_tepat_pada_waktu_prediksi_belum_dihitung():
    # bulan ke-1: prediksi saat gadai aktif, pembayaran 5 menit kemudian belum boleh terlihat
    hasil = fitur_kecil([gadai("GD-1", "2024-01-10 09:00")], [bayar("GD-1", "2024-01-10 09:05", 1, 1)],
                        batas="2024-03-31 23:59:59").set_index("bulan_ke")
    assert hasil.loc[1, "tertunggak_saat_prediksi"] == 0
    assert hasil.loc[2, "tertunggak_saat_prediksi"] == 0  # bulan 1 lunas sebelum jatuh tempo


def test_lelang_sebelum_waktu_prediksi():
    transaksi = [gadai("GD-1", "2023-01-10 09:00", lelang="2023-06-12 10:00"),
                 gadai("GD-2", "2023-06-20 09:00")]
    hasil = fitur_kecil(transaksi, [], batas="2023-08-31 23:59:59")
    gd2 = hasil[hasil.kode_gadai == "GD-2"].set_index("bulan_ke")
    assert gd2.loc[1, "pernah_dilelang"] == 1
    gd1 = hasil[hasil.kode_gadai == "GD-1"]
    assert (gd1.pernah_dilelang == 0).all()


def test_gadai_lain_aktif_dan_tertunggak():
    transaksi = [gadai("GD-1", "2024-01-10 09:00"), gadai("GD-2", "2024-03-05 09:00", diminta=500_000,
                                                          disetujui=400_000, maks=500_000)]
    pembayaran = [bayar("GD-2", "2024-04-04 10:00", 1, 1)]  # GD-1 tidak pernah dibayar
    hasil = fitur_kecil(transaksi, pembayaran, batas="2024-05-31 23:59:59")
    gd2 = hasil[hasil.kode_gadai == "GD-2"].set_index("bulan_ke")
    # saat GD-2 aktif (5 Mar): GD-1 aktif dengan 1 bulan lewat tanpa bayar (jatuh tempo 10 Feb)
    assert gd2.loc[1, "gadai_aktif_lain"] == 1
    assert gd2.loc[1, "gadai_lain_tertunggak"] == 1
    assert gd2.loc[1, "rasio_disetujui"] == pytest.approx(0.8)
    assert gd2.loc[1, "rasio_maks"] == pytest.approx(0.8)
    gd1 = hasil[hasil.kode_gadai == "GD-1"].set_index("bulan_ke")
    # GD-1 bulan ke-2 (prediksi 11 Feb): GD-2 belum ada
    assert gd1.loc[2, "gadai_aktif_lain"] == 0
    # GD-1 bulan ke-3 (prediksi 11 Mar): GD-2 aktif, belum lewat jatuh tempo → tidak tertunggak
    assert gd1.loc[3, "gadai_aktif_lain"] == 1
    assert gd1.loc[3, "gadai_lain_tertunggak"] == 0


def test_rasio_telat_terakhir_enam_jatuh_tempo():
    # 8 jatuh tempo: 2 pertama dibayar tepat, 6 berikutnya tidak → saat bulan ke-9, 6 terakhir semua telat
    pembayaran = [bayar("GD-1", "2024-02-09 10:00", 1, 1), bayar("GD-1", "2024-03-09 10:00", 2, 2)]
    hasil = fitur_kecil([gadai("GD-1", "2024-01-10 09:00")], pembayaran, batas="2024-10-31 23:59:59")
    b9 = hasil.set_index("bulan_ke").loc[9]
    assert b9.rasio_telat_terakhir == 1.0
    assert b9.rasio_telat_anggota == pytest.approx(6 / 8)


def test_kecamatan_digabung_bila_tidak_dalam_daftar():
    t = pd.DataFrame([gadai("GD-1", "2024-01-10 09:00")])
    b = pd.DataFrame([], columns=KOLOM_BAYAR)
    unit = buat_label(t, b, T("2024-02-29 23:59:59"))
    assert hitung_fitur(unit, t, b, ANGGOTA).kecamatan.iloc[0] == "Kare"
    assert hitung_fitur(unit, t, b, ANGGOTA, kecamatan_dipakai=["Mejayan"]).kecamatan.iloc[0] == "gabungan"
    # data dari API tidak membawa kecamatan (model tidak memakainya sejak v2)
    tanpa = hitung_fitur(unit, t, b, ANGGOTA.drop(columns=["kecamatan", "kabupaten"]))
    assert tanpa.kecamatan.iloc[0] == "tidak diketahui"
    lengkap = hitung_fitur(unit, t, b, ANGGOTA)
    pd.testing.assert_frame_equal(tanpa.drop(columns="kecamatan"), lengkap.drop(columns="kecamatan"))


def test_daftar_fitur_tanpa_kolom_terlarang():
    assert not set(DAFTAR_FITUR) & set(KOLOM_TERLARANG)
    assert set(FITUR_KATEGORI) <= set(DAFTAR_FITUR)
    assert "menunggak" not in DAFTAR_FITUR
    assert set(FITUR_MODEL) <= set(DAFTAR_FITUR)
    assert len(FITUR_MODEL) == len(set(FITUR_MODEL))


def test_pilih_kecamatan_dari_data_latih():
    latih = pd.Series(["Mejayan"] * 200 + ["Kare"] * 150 + ["Sawahan"] * 40)
    assert pilih_kecamatan(latih) == ["Kare", "Mejayan"]
    assert pilih_kecamatan(latih, minimal=10) == ["Kare", "Mejayan", "Sawahan"]


# ---------- data penuh ----------

ADA_DATA = (config.DATA_SUMBER / "TransaksiGadai.csv").exists()


@pytest.fixture(scope="module")
def penuh():
    if not ADA_DATA:
        pytest.skip("data seeder tidak tersedia")
    d = data.muat_semua()
    unit = buat_label(d["transaksi"], d["pembayaran"], config.BATAS_DATA)
    fitur = hitung_fitur(unit, d["transaksi"], d["pembayaran"], d["anggota"])
    return d, unit, fitur


def sampel(unit, fitur, n=150, seed=7):
    """Baris acak, diperkaya dengan kasus yang paling rawan bocor."""
    acak = np.random.default_rng(seed)
    gabung = fitur
    kelompok = [gabung[gabung.bulan_ke == 1], gabung[gabung.tertunggak_saat_prediksi > 0],
                gabung[gabung.pernah_dilelang == 1], gabung[gabung.gadai_lain_tertunggak > 0], gabung]
    indeks = set()
    for k in kelompok:
        indeks.update(acak.choice(k.index, size=min(n // len(kelompok), len(k)), replace=False).tolist())
    return sorted(indeks)


def potong(d, baris):
    """Data satu anggota yang sudah terjadi sebelum waktu prediksi (yang dikirim backend ke API)."""
    waktu = baris.waktu_prediksi
    t = d["transaksi"]
    t = t[(t.kode_anggota == baris.kode_anggota) & (t.tanggal_gadai <= waktu)].copy()
    for kolom in ["tanggal_tebus", "tanggal_lelang"]:
        t.loc[t[kolom] >= waktu, kolom] = pd.NaT
    b = d["pembayaran"]
    b = b[b.kode_gadai.isin(t.kode) & (b.tanggal_bayar < waktu)]
    a = d["anggota"][d["anggota"].kode_anggota == baris.kode_anggota]
    return t, b, a


def test_potong_waktu_fitur_sama_persis(penuh):
    d, unit, fitur = penuh
    kolom_unit = ["kode_gadai", "kode_anggota", "jenis_barang", "bulan_ke", "jatuh_tempo", "waktu_prediksi"]
    beda = []
    for i in sampel(unit, fitur):
        baris = unit.loc[i]
        t, b, a = potong(d, baris)
        hasil = hitung_fitur(unit.loc[[i], kolom_unit], t, b, a).loc[i]
        harap = fitur.loc[i]
        for kolom in DAFTAR_FITUR:
            x, y = hasil[kolom], harap[kolom]
            sama = (pd.isna(x) and pd.isna(y)) or (x == y) or (
                isinstance(x, float) and isinstance(y, float) and np.isclose(x, y))
            if not sama:
                beda.append((i, kolom, x, y))
    assert not beda, f"fitur berbeda setelah data dipotong (bocor?): {beda[:10]}"


def test_urutan_baris_tidak_berpengaruh(penuh):
    d, unit, fitur = penuh
    acak = np.random.default_rng(3)
    t = d["transaksi"].sample(frac=1, random_state=1)
    b = d["pembayaran"].sample(frac=1, random_state=2)
    u = unit.loc[acak.permutation(unit.index)]
    hasil = hitung_fitur(u, t, b, d["anggota"]).loc[fitur.index]
    pd.testing.assert_frame_equal(hasil, fitur)


def test_kolom_terlarang_tidak_dipakai(penuh):
    d, unit, fitur = penuh
    t = d["transaksi"].assign(status="dilelang", jatuh_tempo=T("2030-01-01"), hasil_lelang=1)
    pd.testing.assert_frame_equal(hitung_fitur(unit, t, d["pembayaran"], d["anggota"]), fitur)
