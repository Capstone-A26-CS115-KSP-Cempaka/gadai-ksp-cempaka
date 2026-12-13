"""Tes definisi label prediksi tunggakan (tim DS).

Label: jatuh tempo ke-n menunggak bila bunga sampai bulan ke-n belum lunas pada akhir hari
jatuh tempo (23.59 WIB) dan gadai masih aktif pada hari itu. Jatuh tempo ke-n = tanggal gadai
+ n bulan, tanggal yang tidak ada → hari terakhir bulan itu (BR-03, sama dengan `tambahBulan`
di backend/src/utils/hitung.js). Tanpa toleransi hari: telat sehari pun menunggak.
"""

import pandas as pd
import pytest

from app.ds_prediksi_tunggakan.data import (
    KOLOM_TERLARANG,
    ke_wib,
    rapikan_anggota,
    rapikan_pembayaran,
    rapikan_transaksi,
)
from app.ds_prediksi_tunggakan.label import buat_label, jatuh_tempo_ke

BATAS = pd.Timestamp("2026-10-31 23:59:59")
T = pd.Timestamp


def gadai(kode="GD-1", tanggal="2024-01-10 09:00", tebus=None, lelang=None, anggota="AG-1"):
    return {
        "kode": kode,
        "kode_anggota": anggota,
        "jenis_barang": "Laptop",
        "pinjaman_disetujui": 1_000_000,
        "tanggal_gadai": T(tanggal),
        "tanggal_tebus": T(tebus) if tebus else pd.NaT,
        "tanggal_lelang": T(lelang) if lelang else pd.NaT,
    }


def bayar(tanggal, dari, sampai, kode="GD-1"):
    return {"kode_gadai": kode, "tanggal_bayar": T(tanggal), "bulan_dari": dari, "bulan_sampai": sampai}


def label(transaksi, pembayaran=(), batas=BATAS):
    t = pd.DataFrame(transaksi)
    b = pd.DataFrame(list(pembayaran), columns=["kode_gadai", "tanggal_bayar", "bulan_dari", "bulan_sampai"])
    return buat_label(t, b, batas).set_index("bulan_ke")


# ---------- jatuh tempo (BR-03) ----------

@pytest.mark.parametrize(
    "tanggal, n, harap",
    [
        ("2024-01-10 09:00", 1, "2024-02-10"),
        ("2022-01-31 10:00", 1, "2022-02-28"),  # tanggal 31 di Februari → hari terakhir
        ("2022-01-31 10:00", 2, "2022-03-31"),  # tetap mengacu tanggal asli, bukan 28
        ("2022-01-31 10:00", 3, "2022-04-30"),
        ("2024-01-31 10:00", 1, "2024-02-29"),  # tahun kabisat
        ("2021-11-29 10:00", 3, "2022-02-28"),
    ],
)
def test_jatuh_tempo_br03(tanggal, n, harap):
    assert jatuh_tempo_ke(T(tanggal), n) == T(harap)


# ---------- batas waktu bayar ----------

def test_bayar_2330_di_hari_jatuh_tempo_tidak_menunggak():
    hasil = label([gadai()], [bayar("2024-02-10 23:30", 1, 1)], batas=T("2024-02-29 23:59:59"))
    assert hasil.loc[1, "menunggak"] == 0


def test_bayar_0010_keesokan_harinya_menunggak():
    hasil = label([gadai()], [bayar("2024-02-11 00:10", 1, 1)], batas=T("2024-02-29 23:59:59"))
    assert hasil.loc[1, "menunggak"] == 1


def test_tanpa_toleransi_hari_telat_sehari_pun_menunggak():
    hasil = label([gadai()], [bayar("2024-02-11 09:00", 1, 1)], batas=T("2024-02-29 23:59:59"))
    assert hasil.loc[1, "menunggak"] == 1


def test_bayar_di_muka_dua_bulan():
    hasil = label([gadai()], [bayar("2024-02-05 10:00", 1, 2)], batas=T("2024-03-31 23:59:59"))
    assert hasil.loc[1, "menunggak"] == 0
    assert hasil.loc[2, "menunggak"] == 0
    # saat memprediksi bulan ke-2 (akhir jatuh tempo ke-1) bunganya sudah lunas
    assert not hasil.loc[1, "sudah_lunas_saat_prediksi"]
    assert hasil.loc[2, "sudah_lunas_saat_prediksi"]


def test_telat_lalu_melunasi():
    pembayaran = [bayar("2024-02-15 10:00", 1, 1), bayar("2024-03-09 10:00", 2, 2)]
    hasil = label([gadai()], pembayaran, batas=T("2024-03-31 23:59:59"))
    assert hasil.loc[1, "menunggak"] == 1
    assert hasil.loc[2, "menunggak"] == 0


def test_tunggakan_bersifat_kumulatif():
    # bulan ke-1 dan ke-2 baru dibayar 12 Mar (lewat jatuh tempo ke-2), bulan ke-3 tidak dibayar
    hasil = label([gadai()], [bayar("2024-03-12 10:00", 1, 2)], batas=T("2024-04-30 23:59:59"))
    assert hasil.menunggak.tolist() == [1, 1, 1]
    # dilunasi sebelum jatuh tempo ke-3 → bulan ke-3 tidak menunggak
    hasil = label([gadai()], [bayar("2024-03-12 10:00", 1, 3)], batas=T("2024-04-30 23:59:59"))
    assert hasil.menunggak.tolist() == [1, 1, 0]


# ---------- gadai selesai ----------

def test_ditebus_di_hari_jatuh_tempo_tidak_menunggak():
    hasil = label([gadai(tebus="2024-02-10 15:00")], batas=T("2024-06-30 23:59:59"))
    assert list(hasil.index) == [1]
    assert hasil.loc[1, "menunggak"] == 0


def test_ditebus_sebelum_jatuh_tempo_tidak_ada_baris():
    hasil = label([gadai(tebus="2024-03-05 10:00")], [bayar("2024-02-09 10:00", 1, 1)],
                  batas=T("2024-06-30 23:59:59"))
    assert list(hasil.index) == [1]  # jatuh tempo 10 Mar tidak ikut, gadai sudah selesai


def test_menunggak_lalu_dilelang_berhenti_di_bulan_lelang():
    # tidak pernah bayar: 4 bulan menunggak, masa tenggang 1 bulan, dilelang bulan ke-5
    hasil = label([gadai(lelang="2024-06-12 10:00")], batas=T("2024-12-31 23:59:59"))
    assert list(hasil.index) == [1, 2, 3, 4, 5]
    assert hasil.menunggak.tolist() == [1, 1, 1, 1, 1]


def test_dilelang_di_hari_jatuh_tempo_masih_dihitung():
    hasil = label([gadai(lelang="2024-06-10 10:00")], batas=T("2024-12-31 23:59:59"))
    assert list(hasil.index) == [1, 2, 3, 4, 5]


# ---------- batas data ----------

def test_jatuh_tempo_setelah_batas_tidak_ikut():
    hasil = label([gadai(tanggal="2026-09-15 09:00")], [bayar("2026-10-14 10:00", 1, 1)])
    assert list(hasil.index) == [1]  # 15 Okt ikut, 15 Nov lewat batas 31 Okt 2026


def test_jatuh_tempo_tepat_di_hari_batas_ikut():
    hasil = label([gadai(tanggal="2026-09-30 09:00")])
    assert list(hasil.index) == [1]
    assert hasil.loc[1, "jatuh_tempo"] == T("2026-10-30")
    hasil = label([gadai(tanggal="2026-08-31 09:00")])
    assert hasil.jatuh_tempo.max() == T("2026-10-31")


def test_gadai_tanpa_jatuh_tempo_sebelum_batas_tidak_punya_baris():
    hasil = label([gadai(tanggal="2026-10-20 09:00")])
    assert hasil.empty


# ---------- kolom pendukung ----------

def test_waktu_prediksi():
    hasil = label([gadai()], [bayar("2024-02-09 10:00", 1, 1)], batas=T("2024-03-31 23:59:59"))
    assert hasil.loc[1, "waktu_prediksi"] == T("2024-01-10 09:00")  # saat gadai aktif
    assert hasil.loc[2, "waktu_prediksi"] == T("2024-02-11 00:00")  # setelah jatuh tempo ke-1 lewat


def test_kolom_dan_beberapa_gadai():
    hasil = buat_label(
        pd.DataFrame([gadai("GD-1"), gadai("GD-2", tanggal="2024-01-31 10:00", anggota="AG-2")]),
        pd.DataFrame([bayar("2024-02-09 10:00", 1, 1, kode="GD-1")]),
        T("2024-02-29 23:59:59"),
    )
    assert {"kode_gadai", "kode_anggota", "jenis_barang", "bulan_ke", "jatuh_tempo", "waktu_prediksi",
            "sudah_lunas_saat_prediksi", "menunggak"} <= set(hasil.columns)
    assert hasil.set_index("kode_gadai").menunggak.to_dict() == {"GD-1": 0, "GD-2": 1}


# ---------- data.py ----------

def test_ke_wib():
    assert ke_wib(pd.Series(["2021-11-25T10:44:00+07:00"]))[0] == T("2021-11-25 10:44")
    assert ke_wib(pd.Series(["2021-11-25T03:44:00Z"]))[0] == T("2021-11-25 10:44")
    assert ke_wib(pd.Series([None])).isna().all()


def test_pembayaran_batal_tidak_dihitung():
    mentah = pd.DataFrame({
        "kode_kuitansi": ["KW-1", "KW-2"], "kode_gadai": ["GD-1", "GD-1"],
        "tanggal_bayar": ["2024-02-09T10:00:00+07:00", "2024-02-09T11:00:00+07:00"],
        "bulan_dari": [1, 1], "bulan_sampai": [3, 1], "nominal": [60000, 20000],
        "metode": ["tunai", "tunai"], "status": ["batal", "valid"], "alasan_batal": ["Salah input bulan", None],
        "dicatat_oleh": ["wahyu", "wahyu"],
    })
    rapi = rapikan_pembayaran(mentah)
    assert rapi.kode_kuitansi.tolist() == ["KW-2"]
    hasil = buat_label(pd.DataFrame([gadai()]), rapi, T("2024-03-31 23:59:59")).set_index("bulan_ke")
    assert hasil.menunggak.tolist() == [0, 1]


def test_kolom_terlarang_dibuang():
    mentah = pd.DataFrame([{
        "kode": "GD-1", "kode_pengajuan": "PG-1", "kode_anggota": "AG-1", "jenis_barang": "Laptop", "merek": "Asus",
        "jumlah": 1.0, "deskripsi": "x", "nama_barang_snap": "x", "nilai_acuan_snap": 2_000_000, "persen_snap": 80,
        "sumber_acuan": "tepat", "estimasi_taksiran": 2_000_000, "pinjaman_maks_acuan": 1_600_000,
        "pinjaman_diminta": 1_600_000, "pinjaman_disetujui": 1_500_000, "bunga_persen": 2, "bunga_per_bulan": 30000,
        "tanggal_gadai": "2024-01-10T09:00:00+07:00", "jatuh_tempo": "2024-05-10", "lokasi_barang": "Rak A-01",
        "status": "dilelang", "tanggal_tebus": None, "metode_tebus": None, "pokok_tebus": None, "bunga_tebus": None,
        "tanggal_lelang": "2024-06-12T10:00:00+07:00", "hasil_lelang": 1_700_000, "dibuat_oleh": "wahyu",
        "sumber_data": "historis",
    }])
    rapi = rapikan_transaksi(mentah)
    assert not set(KOLOM_TERLARANG) & set(rapi.columns)
    assert rapi.loc[0, "tanggal_gadai"] == T("2024-01-10 09:00")
    assert rapi.loc[0, "tanggal_lelang"] == T("2024-06-12 10:00")


def test_anggota_tanpa_data_pribadi():
    mentah = pd.DataFrame([{
        "kode_anggota": "AG-0001", "nama_sesuai_ktp": "Ayu", "alamat": "RT 02 RW 03, Desa Morang, Kec. Kare, Kab. Madiun",
        "nomor_telepon": "0812", "status_akun": "aktif", "sumber_data": "historis",
        "dibuat_pada": "2016-01-05T00:00:00+07:00",
    }])
    rapi = rapikan_anggota(mentah)
    assert list(rapi.columns) == ["kode_anggota", "tanggal_daftar", "kecamatan", "kabupaten"]
    assert rapi.loc[0, "kecamatan"] == "Kare" and rapi.loc[0, "kabupaten"] == "Madiun"
