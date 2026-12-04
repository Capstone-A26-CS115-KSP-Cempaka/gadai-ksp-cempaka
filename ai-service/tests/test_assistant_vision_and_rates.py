import io
import json
from unittest.mock import patch
from fastapi.testclient import TestClient
from app.main import app, assistant

client = TestClient(app)


def _dummy_png_bytes() -> bytes:
    return b"\x89PNG\r\n\x1a\n" + b"\x00" * 32


def test_chat_image_rejects_fake_image_magic_bytes():
    fake_png = io.BytesIO(b"ini cuma teks biasa yang dikasih label image/png")
    res = client.post(
        "/api/v1/assistant/chat/image",
        data={"user_id": "tester_magic"},
        files={"file": ("palsu.png", fake_png, "image/png")},
    )
    assert res.status_code == 400
    assert "bukan gambar" in res.json()["detail"].lower()


def test_chat_image_rejects_more_than_four_files():
    png = _dummy_png_bytes()
    res = client.post(
        "/api/v1/assistant/chat/image",
        data={"user_id": "tester_limit"},
        files={
            "file": ("1.png", io.BytesIO(png), "image/png"),
            "file_2": ("2.png", io.BytesIO(png), "image/png"),
            "file_3": ("3.png", io.BytesIO(png), "image/png"),
            "file_4": ("4.png", io.BytesIO(png), "image/png"),
            "file_5": ("5.png", io.BytesIO(png), "image/png"),
        },
    )
    assert res.status_code == 400
    assert "maksimal unggah 4 foto" in res.json()["detail"].lower()


def test_chat_image_rejects_duplicate_file_field():
    png = _dummy_png_bytes()
    res = client.post(
        "/api/v1/assistant/chat/image",
        data={"user_id": "tester_dup"},
        files=[
            ("file", ("1.png", io.BytesIO(png), "image/png")),
            ("file", ("2.png", io.BytesIO(png), "image/png")),
        ],
    )
    assert res.status_code == 400
    assert "lebih dari satu kali" in res.json()["detail"].lower()


def test_chat_image_valid_payload_with_rates_override_and_estimate():
    png = _dummy_png_bytes()
    mock_result = {
        "intent": "jenis_barang",
        "source": "vision_gemini-3.5-flash-lite",
        "items": [
            {
                "item_number": 1,
                "item_name": "Rice Cooker",
                "category_key": "elektronik_rumah_tangga",
                "category_label": "Elektronik Rumah Tangga",
                "visual_condition": "Bodi tampak utuh dan bersih.",
                "estimated_price_min": 150000,
                "estimated_price_max": 250000,
                "estimated_loan_min": 117000,
                "estimated_loan_max": 195000,
                "max_loan_percentage": 0.78,
                "follow_up_fields": ["Merek & Tipe lengkap", "Kapasitas / Ukuran", "Kelengkapan & kondisi fungsi"],
            }
        ],
        "followup_template": "**Detail Rice Cooker**\n- Merek & Tipe lengkap: ",
        "reply": (
            "**Hasil Identifikasi Awal: Rice Cooker**\n"
            "- **Perkiraan Nilai Taksiran Awal:** Rp150.000 – Rp250.000\n"
            "- **Perkiraan Pokok Pinjaman (78%):** Rp117.000 – Rp195.000"
        ),
    }
    override_payload = json.dumps({"category_percentages": {"elektronik_rumah_tangga": 0.78}})
    with patch.object(assistant, "analyze_collateral_images", return_value=mock_result) as mock_fn:
        res = client.post(
            "/api/v1/assistant/chat/image",
            data={
                "user_id": "tester_ok",
                "message": "Cek barang ini",
                "rates_override": override_payload,
            },
            files={"file": ("rice_cooker.png", io.BytesIO(png), "image/png")},
        )
    assert res.status_code == 200
    body = res.json()
    assert body["intent"] == "jenis_barang"
    assert body["items"][0]["max_loan_percentage"] == 0.78
    assert body["items"][0]["estimated_loan_max"] == 195000
    assert "###" not in body["reply"]
    assert "```" not in body["reply"]
    assert mock_fn.call_args.kwargs["rates_override"] == {
        "category_percentages": {"elektronik_rumah_tangga": 0.78}
    }


def test_chat_text_rejects_out_of_range_category_percentage():
    res = client.post(
        "/api/v1/assistant/chat",
        json={
            "message": "Kalau laptop taksiran 5 juta berapa?",
            "user_id": "tester_rate_invalid",
            "rates_override": {"category_percentages": {"elektronik_gadget": 1.50}},
        },
    )
    assert res.status_code == 422


def test_chat_text_supports_rates_override():
    math_out = assistant._compute_pawn_math(
        "Kalau laptop taksiran 5 juta bunga per bulan berapa?",
        "(Belum ada percakapan sebelumnya)",
        rates_override={"monthly_interest_rate": 0.03, "category_percentages": {"elektronik_gadget": 0.75}},
    )
    assert "75%" in math_out
    assert "3%" in math_out
    assert "Rp3.750.000" in math_out