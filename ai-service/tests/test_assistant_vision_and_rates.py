import io
from unittest.mock import patch
from fastapi.testclient import TestClient
from app.main import app, assistant

client = TestClient(app)


def _dummy_png_bytes() -> bytes:
    # Header valid PNG 8-byte + payload minimal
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


def test_chat_image_valid_payload_redirects_to_cek_barang():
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
                "max_loan_percentage": 0.70,
                "follow_up_fields": ["Merek & Kapasitas", "Kondisi fungsi", "Kelengkapan"],
            }
        ],
        "followup_template": "[Detail Rice Cooker]\n- Merek & Kapasitas: ",
        "reply": "Hasil identifikasi awal: Rice Cooker. Silakan buka menu Cek Barang.",
    }
    with patch.object(assistant, "analyze_collateral_images", return_value=mock_result):
        res = client.post(
            "/api/v1/assistant/chat/image",
            data={"user_id": "tester_ok", "message": "Cek barang ini"},
            files={"file": ("rice_cooker.png", io.BytesIO(png), "image/png")},
        )
    assert res.status_code == 200
    body = res.json()
    assert body["intent"] == "jenis_barang"
    assert len(body["items"]) == 1
    assert "Cek Barang" in body["reply"]


def test_chat_text_supports_rates_override():
    math_out = assistant._compute_pawn_math(
        "Kalau laptop taksiran 5 juta bunga per bulan berapa?",
        "(Belum ada percakapan sebelumnya)",
        rates_override={"monthly_interest_rate": 0.03, "category_percentages": {"elektronik_gadget": 0.75}},
    )
    assert "75%" in math_out
    assert "3%" in math_out
    assert "Rp3.750.000" in math_out