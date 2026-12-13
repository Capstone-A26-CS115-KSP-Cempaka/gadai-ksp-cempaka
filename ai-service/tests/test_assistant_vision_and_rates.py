import io
import json
from unittest.mock import MagicMock

from fastapi.testclient import TestClient
from PIL import Image

import app.main as main_module
from app.chatbot import KSPAssistant, PAWN_MONTHLY_RATE
from app.main import app


def _make_sample_jpeg_bytes() -> bytes:
    img = Image.new("RGB", (64, 64), color=(200, 210, 220))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    return buf.getvalue()


def _make_sample_webp_bytes() -> bytes:
    img = Image.new("RGB", (64, 64), color=(180, 190, 200))
    buf = io.BytesIO()
    img.save(buf, format="WEBP")
    return buf.getvalue()


def test_health_and_endpoints_with_real_ksp_assistant():
    """Memastikan kontrak antarmuka antara app/main.py dan KSPAssistant asli berjalan 200 OK."""
    client = TestClient(app)

    res_health = client.get("/health")
    assert res_health.status_code == 200
    health_data = res_health.json()
    assert health_data.get("status") == "ok"
    assert "vector_mode" in health_data

    res_chat = client.post(
        "/api/v1/assistant/chat",
        json={
            "message": "Simulasi gadai laptop harga Rp 5.000.000",
            "user_id": "test_user_hafizh",
            "transaction_context": "Gadai #GD-001: Laptop Asus, Pokok Rp2.000.000, Jatuh tempo 2026-12-20",
        },
    )
    assert res_chat.status_code == 200
    chat_data = res_chat.json()
    assert "reply" in chat_data
    assert "###" not in chat_data["reply"]
    assert "```" not in chat_data["reply"]
    assert PAWN_MONTHLY_RATE == 0.02

    real_assistant = main_module.assistant
    original_client = real_assistant.gemini_client
    try:
        mock_client = MagicMock()
        mock_resp = MagicMock()
        mock_resp.text = json.dumps({
            "items": [
                {
                    "item_name": "Rice Cooker",
                    "category_key": "elektronik_rumah_tangga",
                    "visual_condition": "Bodi bersih dan tampak utuh.",
                    "estimated_price_min": 150000,
                    "estimated_price_max": 250000,
                    "follow_up_fields": ["Merek & Tipe lengkap", "Kapasitas / Ukuran", "Kelengkapan & kondisi fungsi"],
                }
            ]
        })
        mock_client.models.generate_content.return_value = mock_resp
        real_assistant.gemini_client = mock_client

        jpeg_bytes = _make_sample_jpeg_bytes()
        res_img = client.post(
            "/api/v1/assistant/chat/image",
            data={"user_id": "test_user_hafizh", "message": "Cek barang ini"},
            files={"file": ("rice_cooker.jpg", jpeg_bytes, "image/jpeg")},
        )
        assert res_img.status_code == 200
        img_data = res_img.json()
        assert "###" not in img_data["reply"]
        assert "Perkiraan Pasar Kasar dari Foto" in img_data["reply"]
        assert "Cek Barang" in img_data["reply"]
    finally:
        real_assistant.gemini_client = original_client


def test_unknown_category_asks_back_with_category_comparison():
    """Catatan Apis: nominal ada tanpa jenis barang -> tanya balik jenis barang & tampilkan perbandingan plafon."""
    assistant = KSPAssistant()
    note = assistant._compute_pawn_math("kalau barang saya 5 juta, cair berapa?")
    assert "Jenis Barang Belum Disebutkan" in note
    assert "Emas / Logam Mulia (85%): Rp4.250.000" in note
    assert "Elektronik Gadget / Motor (80%): Rp4.000.000" in note


def test_unknown_category_respects_dynamic_rates_override():
    """Persentase pada blok jenis barang belum disebutkan harus mengikuti rates_override dinamis."""
    assistant = KSPAssistant()
    note = assistant._compute_pawn_math(
        "kalau barang saya 5 juta, cair berapa?",
        rates_override={
            "category_percentages": {
                "emas": 0.50,
                "kendaraan_motor": 0.65,
            }
        },
    )
    assert "Emas / Logam Mulia (50%): Rp2.500.000" in note
    assert "Kendaraan Motor (65%): Rp3.250.000" in note


def test_non_simulation_messages_with_numbers_return_empty_math():
    """Pesan status transaksi / tagihan / transfer bernominal tidak boleh memicu kalkulator simulasi."""
    assistant = KSPAssistant()
    non_sim_messages = [
        "Tagihan saya Rp70.000 kapan jatuh temponya?",
        "Nomor gadai saya GD-20261201 statusnya apa?",
        "Saya sudah transfer 500 ribu kemarin, kok belum masuk?",
    ]
    for msg in non_sim_messages:
        assert assistant.classify_intent(msg) == "status_transaksi"
        assert assistant._compute_pawn_math(msg, history_text="USER: simulasi laptop 5 juta") == ""


def test_hypothetical_simulation_with_status_words_still_computes_math():
    """Kalimat simulasi hipotetis tetap masuk ketentuan_gadai & menghitung kalkulator meski ada kata 'gadai saya' / 'jatuh tempo'."""
    assistant = KSPAssistant()
    hypothetical_messages = [
        "Kalau gadai saya emas 5 juta cair berapa?",
        "Saya mau gadai saya laptop 5 juta dapat berapa?",
        "Kalau HP saya 3 juta lewat jatuh tempo bunganya berapa?",
    ]
    for msg in hypothetical_messages:
        assert assistant.classify_intent(msg) == "ketentuan_gadai"
        math_out = assistant._compute_pawn_math(msg)
        assert math_out != ""
        assert "Hasil Simulasi Kalkulator Resmi" in math_out


def test_complaint_escalation_follows_sop_and_operating_hours():
    assistant = KSPAssistant()
    res = assistant.reply("Saya kecewa dan mau komplain pelayanan gadai saya", user_id="u_keluhan")
    assert res["intent"] == "keluhan"
    assert "Teruskan ke Pengurus" in res["reply"]
    assert "07.00–19.00" in res["reply"]
    assert "telah kami catat" not in res["reply"].lower()


def test_non_collateral_item_rejected_in_vision():
    assistant = KSPAssistant()
    mock_client = MagicMock()
    mock_resp = MagicMock()
    mock_resp.text = json.dumps({
        "items": [
            {
                "item_name": "Kartu Tanda Penduduk (KTP)",
                "category_key": "bukan_barang_gadai",
                "visual_condition": "Dokumen identitas pribadi.",
                "rejection_reason": "Dokumen identitas pribadi tidak dapat dijadikan barang jaminan gadai.",
            }
        ]
    })
    mock_client.models.generate_content.return_value = mock_resp
    assistant.gemini_client = mock_client

    out = assistant.analyze_collateral_images(
        images=[(_make_sample_jpeg_bytes(), "image/jpeg")],
        user_id="u_reject",
    )
    assert out["items"][0]["category_key"] == "bukan_barang_gadai"
    assert "Tidak dapat digadaikan" in out["reply"]
    assert "Simulasi Kasar Pokok Pinjaman" not in out["reply"]


def test_followup_reestimate_and_strict_trigger():
    assistant = KSPAssistant()
    mock_client = MagicMock()

    vision_resp = MagicMock()
    vision_resp.text = json.dumps({
        "items": [
            {
                "item_name": "Rice Cooker",
                "category_key": "elektronik_rumah_tangga",
                "visual_condition": "Kondisi luar baik.",
                "estimated_price_min": 150000,
                "estimated_price_max": 250000,
                "follow_up_fields": ["Merek & Tipe lengkap", "Kapasitas / Ukuran", "Kelengkapan & kondisi fungsi"],
            }
        ]
    })
    mock_client.models.generate_content.return_value = vision_resp
    assistant.gemini_client = mock_client

    assistant.analyze_collateral_images(
        images=[(_make_sample_jpeg_bytes(), "image/jpeg")],
        user_id="u_followup",
    )

    assert assistant._is_collateral_followup_detail("Berapa bunga tahun ini?", True) is False
    assert assistant._is_collateral_followup_detail("Bagaimana program gadai di sini?", True) is False

    re_resp = MagicMock()
    re_resp.text = json.dumps({
        "refined_item_name": "Rice Cooker Miyako MCM-508 1.8L",
        "estimated_price_min": 180000,
        "estimated_price_max": 220000,
        "appraisal_notes": "Merek Miyako 1.8L lengkap dus dan nota dalam kondisi mulus.",
    })
    mock_client.models.generate_content.return_value = re_resp

    follow = assistant.reply(
        "Merek Miyako MCM-508, kapasitas 1.8 liter, kelengkapan dus dan nota kondisi mulus",
        user_id="u_followup",
    )
    assert follow["source"] == "vision_followup_appraisal"
    assert "Rice Cooker Miyako MCM-508 1.8L" in follow["reply"]
    assert "bukan nilai taksiran resmi" in follow["reply"]
    assert "Cek Barang" in follow["reply"]


def test_rates_override_and_2_percent_default_math():
    assistant = KSPAssistant()
    math_default = assistant._compute_pawn_math("Simulasi gadai laptop harga Rp 5.000.000")
    assert "2%" in math_default
    assert "Rp4.000.000" in math_default
    assert "Rp80.000" in math_default

    math_custom = assistant._compute_pawn_math(
        "Simulasi gadai laptop harga Rp 5.000.000",
        rates_override={"monthly_interest_rate": 0.015},
    )
    assert "1.5%" in math_custom
    assert "Rp60.000" in math_custom


def test_webp_image_upload_and_word_boundary_guardrail():
    """Verifikasi magic bytes WEBP (data[8:12]) diterima 200 OK dan word boundary mencegah substring match."""
    a = KSPAssistant()

    # Kasus uji langsung yang sebelumnya gagal tanpa \b...\b:
    # "kalau" memicu has_conditional, sedangkan "memasak" mengandung "emas" & "terpercaya" mengandung "rp"
    tricky_oot_queries = [
        "Bagaimana cara memasak nasi goreng spesial?",
        "Kalau cara memasak rendang yang terpercaya gimana?",
        "Jika restoran terpercaya itu buka jam berapa?",
    ]
    for q in tricky_oot_queries:
        assert a.classify_intent(q) == "di_luar_konteks", f"Query seharusnya di_luar_konteks: {q}"

    res_oot = a.reply("Kalau cara memasak rendang yang terpercaya gimana?", user_id="qa_memasak")
    assert res_oot["source"] == "guardrail_out_of_context"

    webp_bytes = _make_sample_webp_bytes()
    assert main_module.detect_real_image_mime(webp_bytes) == "image/webp"

    real_assistant = main_module.assistant
    original_client = real_assistant.gemini_client
    try:
        mock_client = MagicMock()
        mock_resp = MagicMock()
        mock_resp.text = json.dumps({
            "items": [
                {
                    "item_name": "Laptop Asus",
                    "category_key": "elektronik_gadget",
                    "visual_condition": "Kondisi fisik tampak mulus.",
                    "estimated_price_min": 4000000,
                    "estimated_price_max": 5000000,
                    "follow_up_fields": ["Merek & Tipe lengkap", "Spesifikasi", "Kelengkapan"],
                }
            ]
        })
        mock_client.models.generate_content.return_value = mock_resp
        real_assistant.gemini_client = mock_client

        client = TestClient(app)
        res = client.post(
            "/api/v1/assistant/chat/image",
            data={"user_id": "qa_webp"},
            files={"file": ("laptop.webp", webp_bytes, "image/webp")},
        )
        assert res.status_code == 200
        assert res.json()["items"][0]["category_key"] == "elektronik_gadget"
    finally:
        real_assistant.gemini_client = original_client