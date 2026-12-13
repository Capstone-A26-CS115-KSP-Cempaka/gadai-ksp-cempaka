"""Memuat dan merapikan data mentah untuk prediksi tunggakan (tim DS).

Kolom yang berisi keadaan akhir atau hasil gadai dibuang sejak awal (KOLOM_TERLARANG), agar tidak
pernah terbawa menjadi fitur. Tanggal tebus dan lelang tetap disimpan karena dibutuhkan untuk
menentukan apakah gadai masih aktif pada suatu waktu; fitur hanya boleh memakai yang terjadi
sebelum waktu prediksi.
"""

import pandas as pd

from . import config

KOLOM_TERLARANG = (
    "status",            # status akhir gadai (ditebus/dilelang/aktif)
    "jatuh_tempo",       # jatuh tempo saat data diambil, sudah mencerminkan pembayaran masa depan
    "metode_tebus", "pokok_tebus", "bunga_tebus", "hasil_lelang",
    "lokasi_barang", "dibuat_oleh", "sumber_data", "deskripsi", "nama_barang_snap",
    "status_akun",       # status akun saat ini, bukan saat gadai
    "nama_sesuai_ktp", "alamat", "nomor_telepon",  # data pribadi
    "tipe_anggota_tersembunyi",  # tipe anggota tersembunyi (kunci jawaban pola data): dilarang
    "alasan_batal", "dicatat_oleh",
)

KOLOM_TRANSAKSI = [
    "kode", "kode_pengajuan", "kode_anggota", "jenis_barang", "merek", "jumlah", "nilai_acuan_snap",
    "persen_snap", "sumber_acuan", "estimasi_taksiran", "pinjaman_maks_acuan", "pinjaman_diminta",
    "pinjaman_disetujui", "bunga_persen", "bunga_per_bulan", "tanggal_gadai", "tanggal_tebus", "tanggal_lelang",
]
KOLOM_PEMBAYARAN = ["kode_kuitansi", "kode_gadai", "tanggal_bayar", "bulan_dari", "bulan_sampai", "nominal", "metode"]


def ke_wib(nilai: pd.Series) -> pd.Series:
    """Teks waktu ISO (dengan offset apa pun) → jam WIB tanpa zona. Kosong tetap NaT."""
    return pd.to_datetime(nilai, format="ISO8601", utc=True).dt.tz_convert(config.ZONA).dt.tz_localize(None)


def muat_csv(nama: str, folder=None) -> pd.DataFrame:
    """Membaca satu CSV seeder apa adanya, mis. muat_csv("TransaksiGadai")."""
    return pd.read_csv((folder or config.DATA_SUMBER) / f"{nama}.csv")


def rapikan_transaksi(df: pd.DataFrame) -> pd.DataFrame:
    """Kolom aman transaksi gadai, waktu dalam WIB."""
    rapi = df[KOLOM_TRANSAKSI].copy()
    for kolom in ["tanggal_gadai", "tanggal_tebus", "tanggal_lelang"]:
        rapi[kolom] = ke_wib(rapi[kolom])
    return rapi


def rapikan_pembayaran(df: pd.DataFrame, hanya_valid: bool = True) -> pd.DataFrame:
    """Pembayaran bunga; yang `batal` dibuang karena tidak memperpanjang jatuh tempo."""
    if hanya_valid:
        df = df[df.status == "valid"]
    rapi = df[KOLOM_PEMBAYARAN].copy()
    rapi["tanggal_bayar"] = ke_wib(rapi.tanggal_bayar)
    return rapi.reset_index(drop=True)


def rapikan_anggota(df: pd.DataFrame) -> pd.DataFrame:
    """Hanya kode, tanggal daftar, dan wilayah (kecamatan, kabupaten). Nama, alamat lengkap, dan nomor HP dibuang."""
    wilayah = df.alamat.str.extract(r"Kec\. ([^,]+), Kab\. ([^,]+)")
    return pd.DataFrame({
        "kode_anggota": df.kode_anggota,
        "tanggal_daftar": ke_wib(df.dibuat_pada),
        "kecamatan": wilayah[0].str.strip(),
        "kabupaten": wilayah[1].str.strip(),
    })


def muat_semua(folder=None) -> dict:
    """Ketiga tabel yang sudah rapi: transaksi, pembayaran (valid), anggota."""
    return {
        "transaksi": rapikan_transaksi(muat_csv("TransaksiGadai", folder)),
        "pembayaran": rapikan_pembayaran(muat_csv("PembayaranBunga", folder)),
        "anggota": rapikan_anggota(muat_csv("Anggota", folder)),
    }
