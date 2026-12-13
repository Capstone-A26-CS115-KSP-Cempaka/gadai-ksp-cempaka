"""Bentuk permintaan dan jawaban API prediksi tunggakan (tim DS).

Backend mengirim data mentah SATU anggota: semua gadainya (termasuk yang sudah selesai), pembayaran
bunga yang valid, dan tanggal daftar anggota (boleh kosong). ai-service menghitung fitur sendiri (fitur.hitung_fitur), jadi
backend tidak perlu tahu rumus fitur. Waktu boleh dengan zona apa pun; tanpa zona dianggap WIB.
"""

from datetime import date, datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Kode = Annotated[str, Field(min_length=1, max_length=30)]
Uang = Annotated[int, Field(gt=0, le=10**13)]


class _Dasar(BaseModel):
    model_config = ConfigDict(extra="ignore", str_strip_whitespace=True)


class AnggotaMasuk(_Dasar):
    kode: Kode
    tanggal_daftar: datetime | None = None  # tidak dipakai model v2


class GadaiMasuk(_Dasar):
    kode: Kode
    tanggal_gadai: datetime
    tanggal_tebus: datetime | None = None
    tanggal_lelang: datetime | None = None
    jenis_barang: str = Field(min_length=1, max_length=60)
    pinjaman_diminta: Uang
    pinjaman_disetujui: Uang
    pinjaman_maks_acuan: Uang | None = None  # tidak dipakai model v2


class PembayaranMasuk(_Dasar):
    kode_gadai: Kode
    tanggal_bayar: datetime
    bulan_sampai: int = Field(ge=1, le=600)


class PermintaanPrediksi(_Dasar):
    waktu_prediksi: datetime | None = Field(
        default=None, description="Saat prediksi dibuat; kosong = sekarang (WIB).")
    anggota: AnggotaMasuk
    gadai: list[GadaiMasuk] = Field(min_length=1, max_length=500,
                                    description="Semua gadai anggota, termasuk yang sudah ditebus/dilelang.")
    pembayaran: list[PembayaranMasuk] = Field(default_factory=list, max_length=20_000,
                                              description="Pembayaran bunga berstatus valid saja.")
    target: list[Kode] | None = Field(default=None, max_length=500,
                                     description="Kode gadai yang diprediksi; kosong = semua gadai yang masih aktif.")

    @model_validator(mode="after")
    def _kode_konsisten(self):
        kode = [g.kode for g in self.gadai]
        if len(kode) != len(set(kode)):
            raise ValueError("kode gadai tidak boleh dobel")
        dikenal = set(kode)
        asing = sorted({p.kode_gadai for p in self.pembayaran} - dikenal)
        if asing:
            raise ValueError(f"pembayaran untuk gadai yang tidak dikirim: {', '.join(asing[:5])}")
        asing = sorted(set(self.target or []) - dikenal)
        if asing:
            raise ValueError(f"target tidak ada di daftar gadai: {', '.join(asing[:5])}")
        return self


class HasilPrediksi(BaseModel):
    kode: str
    bulan_ke: int = Field(description="Jatuh tempo ke-n yang diprediksi.")
    periode: date = Field(description="Awal periode jatuh tempo itu; kunci simpan bersama transaksi.")
    jatuh_tempo_target: date
    probabilitas_menunggak: float = Field(ge=0, le=1, description="3 desimal.")
    label_risiko: Literal["tinggi", "sedang", "rendah"]
    alasan: str = Field(max_length=200)


class JawabanPrediksi(BaseModel):
    versi_model: str
    waktu_prediksi: datetime
    prediksi: list[HasilPrediksi]
