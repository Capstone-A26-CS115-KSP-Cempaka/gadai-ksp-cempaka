"""Unit data dan label prediksi tunggakan (tim DS).

Satu baris = satu gadai pada satu jatuh tempo (bulan ke-n).
- Jatuh tempo ke-n = tanggal gadai + n bulan; tanggal yang tidak ada → hari terakhir bulan itu
  (BR-03, sama dengan `tambahBulan` di backend/src/utils/hitung.js).
- Baris ada bila jatuh tempo ≤ batas data dan gadai belum selesai (tebus/lelang) sebelum hari itu.
- menunggak = 1 bila bunga sampai bulan ke-n belum lunas pada akhir hari jatuh tempo (23.59 WIB).
  Ditebus pada hari jatuh tempo → 0, karena biaya tebus melunasi semua bunga (K-09).
  Tanpa toleransi hari: telat sehari pun menunggak.
- waktu_prediksi = saat prediksi dibuat: saat gadai aktif (n = 1) atau setelah jatuh tempo
  sebelumnya lewat (n > 1). Fitur hanya boleh memakai data sebelum waktu ini.
"""

import numpy as np
import pandas as pd

SEHARI = pd.Timedelta(days=1)


def jatuh_tempo_ke(tanggal_gadai: pd.Timestamp, n: int) -> pd.Timestamp:
    """Tanggal jatuh tempo bunga bulan ke-n (tanpa jam)."""
    return pd.Timestamp(tanggal_gadai).normalize() + pd.DateOffset(months=n)


def _unit(transaksi: pd.DataFrame, batas: pd.Timestamp) -> pd.DataFrame:
    hari_batas = batas.normalize()
    selesai = transaksi.tanggal_tebus.fillna(transaksi.tanggal_lelang).dt.normalize()
    baris = []
    for t, hari_selesai in zip(transaksi.itertuples(index=False), selesai):
        n = 1
        while True:
            jt = jatuh_tempo_ke(t.tanggal_gadai, n)
            if jt > hari_batas or (pd.notna(hari_selesai) and hari_selesai < jt):
                break
            baris.append((t.kode, n, jt))
            n += 1
    return pd.DataFrame(baris, columns=["kode_gadai", "bulan_ke", "jatuh_tempo"])


def _bulan_terbayar(unit: pd.DataFrame, pembayaran: pd.DataFrame, waktu: str) -> np.ndarray:
    """Bulan bunga terbesar yang sudah dibayar sebelum kolom `waktu` (per baris unit)."""
    if pembayaran.empty:
        return np.zeros(len(unit), dtype=int)
    kiri = unit[["kode_gadai", waktu]].reset_index()
    kiri[waktu] = kiri[waktu].astype("datetime64[ns]")
    kiri = kiri.sort_values(waktu)
    kanan = pembayaran[["kode_gadai", "tanggal_bayar", "bulan_sampai"]].copy()
    kanan["tanggal_bayar"] = kanan.tanggal_bayar.astype("datetime64[ns]")
    kanan = kanan.sort_values("tanggal_bayar")
    kanan = kanan.assign(terbayar=kanan.groupby("kode_gadai").bulan_sampai.cummax())
    gabung = pd.merge_asof(kiri, kanan[["kode_gadai", "tanggal_bayar", "terbayar"]], left_on=waktu,
                           right_on="tanggal_bayar", by="kode_gadai", allow_exact_matches=False)
    return gabung.set_index("index").terbayar.reindex(unit.index).fillna(0).astype(int).to_numpy()


def buat_label(transaksi: pd.DataFrame, pembayaran: pd.DataFrame, batas: pd.Timestamp) -> pd.DataFrame:
    """Tabel unit gadai × jatuh tempo beserta label menunggak.

    transaksi: kode, kode_anggota, jenis_barang, tanggal_gadai, tanggal_tebus, tanggal_lelang (WIB).
    pembayaran: pembayaran valid saja; kode_gadai, tanggal_bayar (WIB), bulan_sampai.
    """
    kolom = ["kode_gadai", "kode_anggota", "jenis_barang", "bulan_ke", "jatuh_tempo", "waktu_prediksi",
             "sudah_lunas_saat_prediksi", "menunggak"]
    unit = _unit(transaksi, batas)
    if unit.empty:
        return pd.DataFrame(columns=kolom)

    info = transaksi.set_index("kode")
    unit["kode_anggota"] = unit.kode_gadai.map(info.kode_anggota)
    unit["jenis_barang"] = unit.kode_gadai.map(info.jenis_barang)
    tanggal_gadai = unit.kode_gadai.map(info.tanggal_gadai)
    jt_sebelumnya = [jatuh_tempo_ke(g, n - 1) for g, n in zip(tanggal_gadai, unit.bulan_ke)]
    unit["waktu_prediksi"] = np.where(unit.bulan_ke == 1, tanggal_gadai, pd.to_datetime(jt_sebelumnya) + SEHARI)
    unit["waktu_prediksi"] = pd.to_datetime(unit.waktu_prediksi)
    unit["batas_bayar"] = unit.jatuh_tempo + SEHARI  # akhir hari jatuh tempo (23.59 WIB)

    terbayar_akhir = _bulan_terbayar(unit, pembayaran, "batas_bayar")
    terbayar_prediksi = _bulan_terbayar(unit, pembayaran, "waktu_prediksi")
    ditebus_hari_itu = unit.kode_gadai.map(info.tanggal_tebus).dt.normalize() == unit.jatuh_tempo

    unit["sudah_lunas_saat_prediksi"] = terbayar_prediksi >= unit.bulan_ke
    unit["menunggak"] = ((terbayar_akhir < unit.bulan_ke) & ~ditebus_hari_itu).astype(int)
    return unit[kolom].reset_index(drop=True)
