"""Rute API prediksi tunggakan (tim DS). Dipasang di app/main.py bersama pemeriksaan X-API-Key.

Dipisah dari main.py agar bisa diuji tanpa memuat asisten (tests/ds_prediksi_tunggakan/test_api.py).
"""

from fastapi import APIRouter, HTTPException

from . import layanan
from .skema import JawabanPrediksi, PermintaanPrediksi

router = APIRouter(tags=["Prediksi Tunggakan"])


@router.post(
    "/api/v1/prediction/next-action",
    response_model=JawabanPrediksi,
    summary="Prediksi risiko tunggakan gadai aktif satu anggota",
    responses={422: {"description": "Data tidak valid"}, 503: {"description": "Model tidak tersedia"}},
)
def prediksi_tunggakan(permintaan: PermintaanPrediksi) -> JawabanPrediksi:
    try:
        return layanan.prediksi(permintaan)
    except layanan.PermintaanTidakValid as e:
        raise HTTPException(status_code=422, detail=str(e)) from e
    except layanan.ModelTidakTersedia as e:
        raise HTTPException(status_code=503, detail=str(e)) from e
