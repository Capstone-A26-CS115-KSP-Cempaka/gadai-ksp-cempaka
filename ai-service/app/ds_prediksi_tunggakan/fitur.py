"""Fitur prediksi tunggakan (tim DS): satu sumber untuk melatih model dan untuk API.

`hitung_fitur()` menerima tabel apa adanya: seluruh data saat melatih, atau data satu anggota
yang dikirim backend saat prediksi. Setiap fitur hanya memakai kejadian sebelum `waktu_prediksi`
(diuji oleh tests/ds_prediksi_tunggakan/test_fitur_kebocoran.py):
- pembayaran dan gadai lain: yang terjadi sebelum waktu prediksi;
- label jatuh tempo lama (riwayat): yang batas bayarnya (akhir hari jatuh tempo) ≤ waktu prediksi;
- tebus dan lelang: yang terjadi sebelum waktu prediksi.
"""

import numpy as np
import pandas as pd

from .label import SEHARI, buat_label

FITUR_GADAI = ["bulan_ke", "jatuh_tempo_pertama", "tertunggak_saat_prediksi", "menunggak_bulan_lalu"]
FITUR_RIWAYAT = ["jumlah_jt_riwayat", "rasio_telat_anggota", "rasio_telat_terakhir", "pernah_dilelang",
                 "gadai_aktif_lain", "gadai_lain_tertunggak"]
FITUR_ANGGOTA = ["kecamatan", "lama_anggota_th"]
FITUR_PINJAMAN = ["jenis_barang", "rasio_disetujui", "rasio_maks", "log_pinjaman"]
FITUR_KALENDER = ["bulan_jatuh_tempo", "tanggal_jatuh_tempo"]
DAFTAR_FITUR = FITUR_GADAI + FITUR_RIWAYAT + FITUR_ANGGOTA + FITUR_PINJAMAN + FITUR_KALENDER
FITUR_KATEGORI = ["kecamatan", "jenis_barang"]

# Kandidat fitur model, hasil pemilihan pada data latih (notebooks/ds_prediksi_tunggakan/02_fitur.ipynb).
# Model final (`model.FITUR`) membuang lagi pernah_dilelang dan kecamatan di 03_model.ipynb (MD-04).
# Dibuang: menunggak_bulan_lalu (sama dengan tertunggak_saat_prediksi > 0), jatuh_tempo_pertama (sama dengan
# bulan_ke = 1), jumlah_jt_riwayat (terus bertambah sejak 2021, bergeser jauh di data uji), gadai_aktif_lain dan
# lama_anggota_th (tidak membedakan), rasio_maks (tumpang tindih dengan rasio_disetujui), tanggal_jatuh_tempo (lemah).
FITUR_MODEL = [
    "tertunggak_saat_prediksi", "bulan_ke",
    "rasio_telat_anggota", "rasio_telat_terakhir", "pernah_dilelang", "gadai_lain_tertunggak",
    "kecamatan", "jenis_barang", "rasio_disetujui", "log_pinjaman", "bulan_jatuh_tempo",
]

JENDELA_TERAKHIR = 6  # rasio telat dihitung dari 6 jatuh tempo terakhir anggota
MIN_BARIS_KECAMATAN = 150  # kecamatan dengan data latih lebih sedikit digabung menjadi "gabungan"
NS = "datetime64[ns]"


def _asof(kiri, waktu_kiri, kanan, waktu_kanan, kunci, sama_boleh):
    """Baris terakhir `kanan` (per kunci) yang terjadi sebelum waktu di `kiri`; sama_boleh = ≤ bukan <."""
    k = kiri[[kunci, waktu_kiri]].reset_index(names="_i")
    k[waktu_kiri] = k[waktu_kiri].astype(NS)
    r = kanan.copy()
    r[waktu_kanan] = r[waktu_kanan].astype(NS)
    if r.empty:
        return pd.DataFrame(index=kiri.index, columns=[c for c in r.columns if c not in (kunci, waktu_kanan)])
    k = k.sort_values([waktu_kiri, "_i"], kind="stable")
    hasil = pd.merge_asof(k, r, left_on=waktu_kiri, right_on=waktu_kanan, by=kunci, allow_exact_matches=sama_boleh)
    return hasil.set_index("_i").reindex(kiri.index)


def _jatuh_tempo(tanggal_gadai: pd.Series, k: np.ndarray) -> pd.Series:
    """Versi vektor `label.jatuh_tempo_ke`: tanggal gadai + k bulan, tanggal disesuaikan akhir bulan."""
    g = tanggal_gadai.dt.normalize()
    bulan_total = g.dt.month.to_numpy() - 1 + k
    tahun = g.dt.year.to_numpy() + bulan_total // 12
    bulan = bulan_total % 12 + 1
    awal = pd.to_datetime(pd.DataFrame({"year": tahun, "month": bulan, "day": 1}))
    hari = np.minimum(g.dt.day.to_numpy(), awal.dt.days_in_month.to_numpy())
    return pd.Series(awal.to_numpy() + pd.to_timedelta(hari - 1, unit="D"), index=tanggal_gadai.index)


def _jumlah_jt_lewat(tanggal_gadai: pd.Series, waktu: pd.Series) -> np.ndarray:
    """Jumlah jatuh tempo yang batas bayarnya (akhir harinya) sudah lewat pada `waktu`."""
    batas = (waktu - SEHARI).dt.normalize()
    k = ((batas.dt.year - tanggal_gadai.dt.year) * 12 + batas.dt.month - tanggal_gadai.dt.month).to_numpy()
    k = np.maximum(k, 0)
    lewat = _jatuh_tempo(tanggal_gadai, k) > batas
    return np.maximum(k - lewat.to_numpy(), 0)


def pilih_kecamatan(kecamatan_latih: pd.Series, minimal: int = MIN_BARIS_KECAMATAN) -> list:
    """Kecamatan yang cukup sering muncul di data latih (untuk analisis per wilayah; model v2 tidak memakainya)."""
    jumlah = kecamatan_latih.value_counts()
    return sorted(jumlah[jumlah >= minimal].index.tolist())


def riwayat_label(transaksi, pembayaran, batas):
    """Label semua jatuh tempo s.d. `batas`, diurutkan menurut batas bayar, dengan kumulatif per anggota."""
    riw = buat_label(transaksi, pembayaran, batas)
    riw = riw.astype({"bulan_ke": int, "menunggak": int, "jatuh_tempo": NS})  # tabel kosong bertipe object
    riw["batas_bayar"] = riw.jatuh_tempo + SEHARI
    riw = riw.sort_values(["batas_bayar", "kode_gadai", "bulan_ke"]).reset_index(drop=True)
    per_anggota = riw.groupby("kode_anggota")
    riw["n_riwayat"] = per_anggota.cumcount() + 1
    riw["telat_riwayat"] = per_anggota.menunggak.cumsum()
    telat_sebelum = per_anggota.telat_riwayat.shift(JENDELA_TERAKHIR).fillna(0)
    riw["rasio_terakhir"] = (riw.telat_riwayat - telat_sebelum) / riw.n_riwayat.clip(upper=JENDELA_TERAKHIR)
    return riw


def hitung_fitur(unit, transaksi, pembayaran, anggota, kecamatan_dipakai=None, riwayat=None):
    """Fitur untuk setiap baris `unit` (kode_gadai, kode_anggota, bulan_ke, jatuh_tempo, waktu_prediksi).

    transaksi, pembayaran (valid), anggota: keluaran `data.rapikan_*`. kecamatan_dipakai: kecamatan yang
    cukup sering muncul di data latih; kecamatan lain menjadi "gabungan". riwayat: hasil `riwayat_label`
    bila sudah dihitung. Kecamatan hanya untuk analisis di notebook (model tidak memakainya sejak v2), jadi
    `anggota` boleh tanpa kolom kecamatan, seperti data dari API.
    """
    u = unit[["kode_gadai", "kode_anggota", "bulan_ke", "jatuh_tempo", "waktu_prediksi"]].copy()
    u["waktu_prediksi"] = u.waktu_prediksi.astype(NS)
    info = transaksi.set_index("kode")
    f = pd.DataFrame(index=unit.index)

    # ---- gadai ini ----
    f["bulan_ke"] = u.bulan_ke.astype(int)
    f["jatuh_tempo_pertama"] = (u.bulan_ke == 1).astype(int)
    bayar = pembayaran[["kode_gadai", "tanggal_bayar", "bulan_sampai"]].astype(
        {"tanggal_bayar": NS, "bulan_sampai": int}).sort_values("tanggal_bayar")
    bayar["terbayar"] = bayar.groupby("kode_gadai").bulan_sampai.cummax()
    bayar = bayar.drop(columns="bulan_sampai")
    terbayar = _asof(u, "waktu_prediksi", bayar, "tanggal_bayar", "kode_gadai", False).terbayar
    f["tertunggak_saat_prediksi"] = (u.bulan_ke - 1 - terbayar.fillna(0).astype(int)).clip(lower=0).astype(int)

    if riwayat is None:
        riwayat = riwayat_label(transaksi, pembayaran, u.waktu_prediksi.max())
    label_lalu = riwayat.set_index(["kode_gadai", "bulan_ke"]).menunggak
    kunci_lalu = pd.MultiIndex.from_arrays([u.kode_gadai, u.bulan_ke - 1])
    f["menunggak_bulan_lalu"] = label_lalu.reindex(kunci_lalu).to_numpy().astype(float)
    f.loc[u.bulan_ke == 1, "menunggak_bulan_lalu"] = np.nan

    # ---- riwayat anggota ----
    kum = riwayat[["kode_anggota", "batas_bayar", "n_riwayat", "telat_riwayat", "rasio_terakhir"]]
    r = _asof(u, "waktu_prediksi", kum, "batas_bayar", "kode_anggota", True)
    n = r.n_riwayat.fillna(0).astype(int)
    f["jumlah_jt_riwayat"] = n
    f["rasio_telat_anggota"] = (r.telat_riwayat.astype(float) / n).where(n > 0)
    f["rasio_telat_terakhir"] = r.rasio_terakhir.astype(float).where(n > 0)

    lelang = transaksi.loc[transaksi.tanggal_lelang.notna(), ["kode_anggota", "tanggal_lelang"]]
    lelang = lelang.sort_values("tanggal_lelang").assign(ada=1)
    f["pernah_dilelang"] = _asof(u, "waktu_prediksi", lelang, "tanggal_lelang", "kode_anggota", False).ada.notna().astype(int)

    # gadai lain milik anggota yang sedang aktif saat prediksi, dan yang punya bunga tertunggak
    lain = u.reset_index(names="_i")[["_i", "kode_gadai", "kode_anggota", "waktu_prediksi"]].merge(
        transaksi[["kode", "kode_anggota", "tanggal_gadai", "tanggal_tebus", "tanggal_lelang"]], on="kode_anggota")
    selesai = lain.tanggal_tebus.fillna(lain.tanggal_lelang)
    lain = lain[(lain.kode != lain.kode_gadai) & (lain.tanggal_gadai < lain.waktu_prediksi)
                & ~(selesai < lain.waktu_prediksi)].reset_index(drop=True)
    if lain.empty:
        f["gadai_aktif_lain"] = 0
        f["gadai_lain_tertunggak"] = 0
    else:
        lain["tanggal_gadai"] = lain.tanggal_gadai.astype(NS)
        terbayar_lain = _asof(lain.rename(columns={"kode_gadai": "kode_ini", "kode": "kode_gadai"}),
                              "waktu_prediksi", bayar, "tanggal_bayar", "kode_gadai", False).terbayar
        lewat = _jumlah_jt_lewat(lain.tanggal_gadai, lain.waktu_prediksi)
        lain["tertunggak"] = (lewat - terbayar_lain.fillna(0).to_numpy()) > 0
        per_baris = lain.groupby("_i").agg(aktif=("kode", "size"), tertunggak=("tertunggak", "sum"))
        f["gadai_aktif_lain"] = per_baris.aktif.reindex(f.index).fillna(0).astype(int)
        f["gadai_lain_tertunggak"] = per_baris.tertunggak.reindex(f.index).fillna(0).astype(int)

    # ---- anggota ----
    data_anggota = anggota.set_index("kode_anggota")
    kecamatan = (u.kode_anggota.map(data_anggota.kecamatan) if "kecamatan" in data_anggota
                 else pd.Series(np.nan, index=u.index, dtype=object)).fillna("tidak diketahui")
    if kecamatan_dipakai is not None:
        kecamatan = kecamatan.where(kecamatan.isin(kecamatan_dipakai), "gabungan")
    f["kecamatan"] = kecamatan.astype(object)
    daftar = u.kode_anggota.map(data_anggota.tanggal_daftar).astype(NS)
    f["lama_anggota_th"] = (u.waktu_prediksi - daftar).dt.days / 365.25

    # ---- barang dan pinjaman (diketahui saat gadai aktif) ----
    pinjaman = u.kode_gadai.map(info.pinjaman_disetujui).astype(float)
    f["jenis_barang"] = u.kode_gadai.map(info.jenis_barang).astype(object)
    f["rasio_disetujui"] = pinjaman / u.kode_gadai.map(info.pinjaman_diminta).astype(float)
    f["rasio_maks"] = pinjaman / u.kode_gadai.map(info.pinjaman_maks_acuan).astype(float)
    f["log_pinjaman"] = np.log(pinjaman)

    # ---- kalender jatuh tempo yang diprediksi ----
    f["bulan_jatuh_tempo"] = u.jatuh_tempo.dt.month.astype(int)
    f["tanggal_jatuh_tempo"] = u.jatuh_tempo.dt.day.astype(int)
    return f[DAFTAR_FITUR]
