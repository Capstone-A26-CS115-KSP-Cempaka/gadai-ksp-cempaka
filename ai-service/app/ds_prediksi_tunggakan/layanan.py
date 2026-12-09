"""Layanan prediksi tunggakan untuk API (tim DS): data mentah satu anggota → peluang, label, alasan.

Jatuh tempo yang diprediksi = jatuh tempo berikutnya yang belum lewat DAN belum dibayar:
    n = max(jatuh tempo yang sudah lewat, bulan bunga terbayar) + 1
Jadi gadai yang sudah membayar bunga bulan ini lebih awal langsung diprediksi untuk bulan berikutnya.
`periode` = awal periode jatuh tempo itu (tanggal gadai untuk n = 1, selain itu jatuh tempo ke-(n-1)
+ 1 hari), sama dengan `waktu_prediksi` saat melatih. Backend menyimpan satu baris per gadai per
periode; prediksi ulang dalam periode yang sama menimpa baris itu.

Fitur dihitung dengan `fitur.hitung_fitur` (sumber yang sama dengan pelatihan) memakai data sebelum
`waktu_prediksi`, sehingga data yang terjadi sesudahnya tidak pernah terpakai.
"""

import os
from datetime import datetime, timezone
from functools import lru_cache
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd

from . import config, model
from .fitur import _jumlah_jt_lewat, hitung_fitur
from .label import SEHARI, jatuh_tempo_ke
from .skema import HasilPrediksi, JawabanPrediksi, PermintaanPrediksi

WIB = ZoneInfo(config.ZONA)
# Kosong di .env (DS_MODEL_PREDIKSI=) dianggap tidak diisi; jalur relatif dihitung dari folder ai-service.
_berkas = Path(os.getenv("DS_MODEL_PREDIKSI", "").strip()
               or config.AI_SERVICE / "models" / "ds_prediksi_tunggakan_v1_produksi.joblib")
BERKAS_MODEL = _berkas if _berkas.is_absolute() else config.AI_SERVICE / _berkas


class PermintaanTidakValid(ValueError):
    """Data masuk lolos skema tetapi tidak masuk akal untuk diprediksi (→ 422)."""


class ModelTidakTersedia(RuntimeError):
    """Berkas model tidak ada atau rusak (→ 503)."""


@lru_cache(maxsize=2)
def _muat(berkas: str) -> dict:
    try:
        return model.muat(berkas)
    except Exception as e:  # berkas hilang, rusak, atau versi pustaka tidak cocok
        raise ModelTidakTersedia(f"model prediksi tidak bisa dimuat: {type(e).__name__}") from e


def bundel_model(berkas=None) -> dict:
    """Bundel model dimuat sekali lalu disimpan di memori."""
    return _muat(str(berkas or BERKAS_MODEL))


def ke_wib(waktu: datetime | None) -> pd.Timestamp:
    """Waktu dengan zona apa pun → jam WIB tanpa zona (format data latih). Tanpa zona dianggap WIB."""
    if waktu is None:
        return pd.NaT
    if waktu.tzinfo is not None:
        waktu = waktu.astimezone(WIB).replace(tzinfo=None)
    return pd.Timestamp(waktu)


def _tabel(p: PermintaanPrediksi):
    kode_anggota = p.anggota.kode
    transaksi = pd.DataFrame({
        "kode": [g.kode for g in p.gadai],
        "kode_anggota": kode_anggota,
        "jenis_barang": [g.jenis_barang for g in p.gadai],
        "pinjaman_diminta": [float(g.pinjaman_diminta) for g in p.gadai],
        "pinjaman_disetujui": [float(g.pinjaman_disetujui) for g in p.gadai],
        "pinjaman_maks_acuan": [float(g.pinjaman_maks_acuan) for g in p.gadai],
        "tanggal_gadai": pd.to_datetime([ke_wib(g.tanggal_gadai) for g in p.gadai]),
        "tanggal_tebus": pd.to_datetime([ke_wib(g.tanggal_tebus) for g in p.gadai]),
        "tanggal_lelang": pd.to_datetime([ke_wib(g.tanggal_lelang) for g in p.gadai]),
    })
    pembayaran = pd.DataFrame({
        # tipe teks sama dengan kolom kode lain (dan data latih dari CSV), syarat merge_asof di fitur.py
        "kode_gadai": pd.Series([b.kode_gadai for b in p.pembayaran], dtype=transaksi.kode.dtype),
        "tanggal_bayar": pd.to_datetime(pd.Series([ke_wib(b.tanggal_bayar) for b in p.pembayaran],
                                                  dtype="datetime64[ns]")),
        "bulan_sampai": pd.Series([b.bulan_sampai for b in p.pembayaran], dtype=int),
    })
    anggota = pd.DataFrame({
        "kode_anggota": [kode_anggota],
        "tanggal_daftar": pd.to_datetime([ke_wib(p.anggota.tanggal_daftar)]),
        "kecamatan": [p.anggota.kecamatan or None],
    })
    return transaksi, pembayaran, anggota


def _unit(transaksi, pembayaran, kode_target, waktu) -> pd.DataFrame:
    """Satu baris per gadai target: jatuh tempo berikutnya yang belum lewat dan belum dibayar."""
    t = transaksi.set_index("kode").loc[kode_target]
    terbayar = (pembayaran[pembayaran.tanggal_bayar < waktu].groupby("kode_gadai").bulan_sampai.max()
                .reindex(t.index).fillna(0).astype(int).to_numpy())
    lewat = _jumlah_jt_lewat(t.tanggal_gadai, pd.Series(waktu, index=t.index))
    n = np.maximum(lewat, terbayar) + 1
    jatuh_tempo = [jatuh_tempo_ke(g, k) for g, k in zip(t.tanggal_gadai, n)]
    periode = [g.normalize() if k == 1 else jatuh_tempo_ke(g, k - 1) + SEHARI
               for g, k in zip(t.tanggal_gadai, n)]
    return pd.DataFrame({
        "kode_gadai": t.index, "kode_anggota": t.kode_anggota.to_numpy(), "bulan_ke": n,
        "jatuh_tempo": pd.to_datetime(jatuh_tempo), "periode": pd.to_datetime(periode),
        "waktu_prediksi": waktu,
    }).reset_index(drop=True)


def _pilih_target(p: PermintaanPrediksi, transaksi, waktu) -> list[str]:
    """Gadai aktif pada `waktu`: sudah dimulai dan belum ditebus/dilelang. Target lain → 422."""
    t = transaksi.set_index("kode")
    mulai = t.tanggal_gadai <= waktu
    selesai = (t.tanggal_tebus.fillna(t.tanggal_lelang) <= waktu)  # NaT → False
    if p.target is None:
        return t.index[mulai & ~selesai].tolist()
    target = list(dict.fromkeys(p.target))
    belum = [k for k in target if not mulai[k]]
    if belum:
        raise PermintaanTidakValid(f"gadai belum dimulai pada waktu prediksi: {', '.join(belum[:5])}")
    tutup = [k for k in target if selesai[k]]
    if tutup:
        raise PermintaanTidakValid(f"gadai sudah ditebus/dilelang: {', '.join(tutup[:5])}")
    return target


def prediksi(p: PermintaanPrediksi, berkas=None, sekarang: datetime | None = None) -> JawabanPrediksi:
    """Prediksi semua gadai target milik satu anggota."""
    bundel = bundel_model(berkas)
    waktu = ke_wib(p.waktu_prediksi or sekarang or datetime.now(timezone.utc))
    transaksi, pembayaran, anggota = _tabel(p)
    kode_target = _pilih_target(p, transaksi, waktu)
    keluaran = {"versi_model": bundel["versi"], "waktu_prediksi": waktu.tz_localize(WIB).to_pydatetime()}
    if not kode_target:
        return JawabanPrediksi(**keluaran, prediksi=[])

    unit = _unit(transaksi, pembayaran, kode_target, waktu)
    fitur = hitung_fitur(unit, transaksi, pembayaran, anggota,
                         kecamatan_dipakai=bundel["kategori"]["kecamatan"])
    hasil = model.prediksi(bundel, fitur)
    alasan = model.alasan(bundel, fitur)
    return JawabanPrediksi(**keluaran, prediksi=[
        HasilPrediksi(
            kode=unit.kode_gadai[i], bulan_ke=int(unit.bulan_ke[i]),
            periode=unit.periode[i].date(), jatuh_tempo_target=unit.jatuh_tempo[i].date(),
            probabilitas_menunggak=float(hasil.probabilitas_menunggak[i]),
            label_risiko=hasil.label_risiko[i], alasan=alasan[i],
        )
        for i in unit.index
    ])
