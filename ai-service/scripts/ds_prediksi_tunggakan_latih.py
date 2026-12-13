"""Melatih model prediksi tunggakan dari data mentah sampai berkas model (tim DS).

Pemakaian (dari folder ai-service):
    python scripts/ds_prediksi_tunggakan_latih.py                 # latih s.d. 2025, untuk dinilai di 04_evaluasi
    python scripts/ds_prediksi_tunggakan_latih.py --produksi      # seluruh data, untuk API (berkas _produksi)
    python scripts/ds_prediksi_tunggakan_latih.py --sampai 2026-06-30 --keluar models/coba.joblib

Setelan, jumlah pohon, ambang, dan daftar fitur diambil dari app/ds_prediksi_tunggakan/model.py
(dipilih di notebooks/ds_prediksi_tunggakan/03_model.ipynb), jadi hasilnya sama dengan notebook.
"""

import argparse
import sys
from pathlib import Path

AI_SERVICE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(AI_SERVICE))

import pandas as pd  # noqa: E402

from app.ds_prediksi_tunggakan import config, data, model  # noqa: E402

BAWAAN_SAMPAI = "2025-12-31"
BAWAAN_KELUAR = AI_SERVICE / "models" / "ds_prediksi_tunggakan_v2.joblib"
BAWAAN_KELUAR_PRODUKSI = AI_SERVICE / "models" / "ds_prediksi_tunggakan_v2_produksi.joblib"


def main(argumen=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--sampai", default=BAWAAN_SAMPAI, help="jatuh tempo terakhir yang dipakai melatih (YYYY-MM-DD)")
    parser.add_argument("--produksi", action="store_true", help="pakai seluruh data s.d. batas data")
    parser.add_argument("--keluar", type=Path, default=None,
                        help="lokasi berkas model (bawaan: _v2.joblib, atau _v2_produksi.joblib dengan --produksi)")
    parser.add_argument("--data", type=Path, default=None, help="folder CSV seeder (bawaan: config.DATA_SUMBER)")
    a = parser.parse_args(argumen)
    a.keluar = a.keluar or (BAWAAN_KELUAR_PRODUKSI if a.produksi else BAWAAN_KELUAR)

    sampai = config.BATAS_DATA.normalize() if a.produksi else pd.Timestamp(a.sampai)
    d = data.muat_semua(a.data)
    bundel, _ = model.bangun_model(d["transaksi"], d["pembayaran"], d["anggota"], sampai=sampai)
    a.keluar.parent.mkdir(parents=True, exist_ok=True)
    model.simpan(bundel, a.keluar)

    print(f"versi          : {bundel['versi']}")
    print(f"dilatih s.d.   : {bundel['batas_latih'].date()} ({bundel['jumlah_baris_latih']} jatuh tempo, "
          f"{bundel['persen_menunggak_latih'] * 100:.2f}% menunggak)")
    print(f"{'fitur (%d)' % len(bundel['fitur']):<15}: {', '.join(bundel['fitur'])}")
    # hanya ASCII: konsol Windows (cp1252) gagal mencetak "≥" saat keluaran dialihkan ke berkas/pipe
    print(f"ambang         : tinggi >= {bundel['ambang']['tinggi']}, rendah < {bundel['ambang']['rendah']}")
    print(f"berkas         : {a.keluar} ({a.keluar.stat().st_size / 1024:.0f} KB)")
    return bundel


if __name__ == "__main__":
    main()
