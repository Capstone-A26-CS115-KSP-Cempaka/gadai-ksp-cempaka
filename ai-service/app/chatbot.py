import csv
import hashlib
import io
import json
import math
import os
import re
from collections import deque
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import faiss
import joblib
import numpy as np
from dotenv import load_dotenv
from sklearn.feature_extraction.text import TfidfVectorizer

try:
    from PIL import Image
    HAS_PIL = True
except ImportError:
    HAS_PIL = False

try:
    from google import genai
    from google.genai import types
    HAS_GENAI = True
except ImportError:
    HAS_GENAI = False

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

DEFAULT_CATEGORY_PERCENTAGES: Dict[str, float] = {
    "emas": 0.85,
    "elektronik_gadget": 0.80,
    "kendaraan_motor": 0.80,
    "sepeda": 0.75,
    "elektronik_rumah_tangga": 0.70,
}

CATEGORY_LABELS: Dict[str, str] = {
    "emas": "Emas / Perhiasan Logam Mulia",
    "elektronik_gadget": "Elektronik Gadget (HP / Laptop / Kamera)",
    "kendaraan_motor": "Kendaraan Bermotor (Motor)",
    "sepeda": "Sepeda",
    "elektronik_rumah_tangga": "Elektronik Rumah Tangga",
}

DEFAULT_MONTHLY_INTEREST_RATE = 0.025  # 2.5% per bulan (30 hari)
DEFAULT_ADMIN_FEE_RATE = 0.01          # 1% biaya administrasi awal (opsional)


def _clean_markdown_output(text: str) -> str:
    """Bersihkan heading ###, garis pemisah ---, dan fenced code blocks agar rapi di bubble chat."""
    if not text:
        return ""
    # Hapus fenced code blocks ```...``` sambil mempertahankan isinya
    cleaned = re.sub(r"```[a-zA-Z0-9_-]*\n?", "", text)
    cleaned = cleaned.replace("```", "")
    # Ubah heading markdown (### Judul) menjadi bold (**Judul**)
    cleaned = re.sub(r"(?m)^#{1,6}\s*(.+?)\s*$", r"**\1**", cleaned)
    # Hapus garis pemisah horizontal (--- atau ***)
    cleaned = re.sub(r"(?m)^\s*[-*_]{3,}\s*$", "", cleaned)
    # Rapikan spasi baris kosong berlebih
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned).strip()
    return cleaned


def _format_rupiah(amount: float) -> str:
    val = int(round(amount))
    return f"Rp{val:,}".replace(",", ".")


def _compress_image_bytes(raw_bytes: bytes, mime_type: str, max_dim: int = 1024, quality: int = 80) -> Tuple[bytes, str]:
    """Kecilkan resolusi foto besar (misal foto WhatsApp) agar upload & pemrosesan Vision API jauh lebih cepat."""
    if not HAS_PIL or not raw_bytes:
        return raw_bytes, mime_type
    try:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            if img.mode in ("RGBA", "P", "LA"):
                background = Image.new("RGB", img.size, (255, 255, 255))
                if img.mode == "P":
                    img = img.convert("RGBA")
                background.paste(img, mask=img.split()[-1] if img.mode in ("RGBA", "LA") else None)
                img = background
            elif img.mode != "RGB":
                img = img.convert("RGB")

            if max(img.size) > max_dim:
                img.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)

            buf = io.BytesIO()
            img.save(buf, format="JPEG", quality=quality, optimize=True)
            compressed = buf.getvalue()
            if len(compressed) < len(raw_bytes):
                return compressed, "image/jpeg"
    except Exception:
        pass
    return raw_bytes, mime_type


class KSPAssistant:
    def __init__(self) -> None:
        self.data_dir = BASE_DIR / "data" / "asisten"
        self.models_dir = BASE_DIR / "models"
        self.models_dir.mkdir(parents=True, exist_ok=True)

        api_key = os.getenv("GEMINI_API_KEY", "").strip()
        self.gemini_client = (
            genai.Client(
                api_key=api_key,
                http_options=types.HttpOptions(timeout=15000),
            )
            if (HAS_GENAI and api_key)
            else None
        )

        # Load intent classifier (Linear SVM + TF-IDF)
        intent_model_path = self.models_dir / "intent_model.joblib"
        self.intent_pipeline = joblib.load(intent_model_path) if intent_model_path.exists() else None

        # Session memory per user_id (maksimal 12 giliran chat terakhir)
        self.sessions: Dict[str, deque] = {}

        # Load & index knowledge base dokumen koperasi
        self.chunks: List[Dict[str, str]] = []
        self.tfidf_vectorizer: Optional[TfidfVectorizer] = None
        self.faiss_index: Optional[faiss.IndexFlatIP] = None
        self._init_knowledge_base()

    def _get_session(self, user_id: str) -> deque:
        if user_id not in self.sessions:
            self.sessions[user_id] = deque(maxlen=12)
        return self.sessions[user_id]

    def _load_documents(self) -> List[Dict[str, str]]:
        docs: List[Dict[str, str]] = []

        md_path = self.data_dir / "ketentuan_gadai.md"
        if md_path.exists():
            raw_md = md_path.read_text(encoding="utf-8")
            sections = re.split(r"(?m)^##+\s+", raw_md)
            for sec in sections:
                sec = sec.strip()
                if not sec:
                    continue
                lines = sec.splitlines()
                title = lines[0].strip()
                body = "\n".join(lines[1:]).strip()
                text_block = f"{title}: {body}" if body else title
                docs.append({"source": "ketentuan_gadai.md", "text": text_block})

        csv_path = self.data_dir / "faq_cadangan.csv"
        if csv_path.exists():
            with csv_path.open("r", encoding="utf-8-sig", newline="") as f:
                reader = csv.DictReader(f)
                for row in reader:
                    q = (row.get("pertanyaan") or row.get("question") or "").strip()
                    a = (row.get("jawaban") or row.get("answer") or "").strip()
                    if q or a:
                        docs.append({"source": "faq_cadangan.csv", "text": f"Tanya: {q}\nJawab: {a}"})

        if not docs:
            docs.append({
                "source": "default_policy",
                "text": (
                    "KSP Cempaka Charta Sejahtera melayani gadai barang berharga dengan tenor standar 30 hari, "
                    "bunga 2,5% per bulan, dan plafon pinjaman sesuai kategori barang: Emas 85%, Elektronik Gadget & "
                    "Kendaraan Motor 80%, Sepeda 75%, Elektronik Rumah Tangga 70%."
                ),
            })
        return docs

    def _init_knowledge_base(self) -> None:
        self.chunks = self._load_documents()
        texts = [c["text"] for c in self.chunks]

        # Bangun TF-IDF + FAISS IndexFlatIP lokal agar retrieval instan tanpa latensi jaringan tambahan
        self.tfidf_vectorizer = TfidfVectorizer(ngram_range=(1, 2), max_features=2048)
        matrix = self.tfidf_vectorizer.fit_transform(texts).toarray().astype("float32")
        if matrix.shape[0] > 0 and matrix.shape[1] > 0:
            faiss.normalize_L2(matrix)
            index = faiss.IndexFlatIP(matrix.shape[1])
            index.add(matrix)
            self.faiss_index = index

    def retrieve_context(self, query: str, top_k: int = 4) -> str:
        if not self.chunks or self.faiss_index is None or self.tfidf_vectorizer is None:
            return ""
        q_vec = self.tfidf_vectorizer.transform([query]).toarray().astype("float32")
        faiss.normalize_L2(q_vec)
        k = min(top_k, len(self.chunks))
        scores, indices = self.faiss_index.search(q_vec, k)

        selected: List[str] = []
        for score, idx in zip(scores[0], indices[0]):
            if idx < 0 or score < 0.08:
                continue
            chunk = self.chunks[idx]
            selected.append(f"[{chunk['source']}] {chunk['text']}")
        return "\n\n".join(selected)

    def _resolve_rates(self, rates_override: Optional[Dict[str, Any]] = None) -> Tuple[Dict[str, float], float]:
        cat_pcts = dict(DEFAULT_CATEGORY_PERCENTAGES)
        monthly_rate = DEFAULT_MONTHLY_INTEREST_RATE

        if isinstance(rates_override, dict):
            custom_cats = rates_override.get("category_percentages")
            if isinstance(custom_cats, dict):
                for k, v in custom_cats.items():
                    if k in cat_pcts and isinstance(v, (int, float)) and 0 < float(v) <= 1.0:
                        cat_pcts[k] = float(v)
            custom_interest = rates_override.get("monthly_interest_rate")
            if isinstance(custom_interest, (int, float)) and 0 <= float(custom_interest) <= 1.0:
                monthly_rate = float(custom_interest)

        return cat_pcts, monthly_rate

    def _detect_category_from_text(self, text: str) -> str:
        low = text.lower()
        if any(w in low for w in ["emas", "cincin", "kalung", "gelang", "anting", "logam mulia", "antam"]):
            return "emas"
        if any(w in low for w in ["motor", "honda", "yamaha", "suzuki", "kawasaki", "vespa", "bpkb", "stnk"]):
            return "kendaraan_motor"
        if any(w in low for w in ["sepeda", "polygon", "united", "brompton", "pacific", "mtb", "roadbike"]):
            return "sepeda"
        if any(w in low for w in ["hp", "handphone", "iphone", "samsung", "xiaomi", "oppo", "vivo", "laptop", "macbook", "asus", "lenovo", "acer", "kamera", "canon", "sony", "tablet", "ipad"]):
            return "elektronik_gadget"
        if any(w in low for w in ["rice cooker", "magic com", "kulkas", "tv", "televisi", "mesin cuci", "kipas", "ac", "blender", "microwave", "setrika", "speaker"]):
            return "elektronik_rumah_tangga"
        return "elektronik_rumah_tangga"

    def _extract_rupiah_amount(self, text: str) -> Optional[float]:
        low = text.lower()
        # Pola angka dengan satuan juta / ribu / rb / jt
        m_unit = re.search(r"(\d+(?:[.,]\d+)?)\s*(juta|jt|ribu|rb)\b", low)
        if m_unit:
            num_str = m_unit.group(1).replace(",", ".")
            try:
                val = float(num_str)
                unit = m_unit.group(2)
                if unit in ("juta", "jt"):
                    return val * 1_000_000
                if unit in ("ribu", "rb"):
                    return val * 1_000
            except ValueError:
                pass

        # Pola angka penuh (misal Rp 5.000.000 atau 5000000)
        m_full = re.search(r"(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{5,})", low)
        if m_full:
            digits = re.sub(r"[^\d]", "", m_full.group(1))
            if digits:
                return float(digits)
        return None

    def _compute_pawn_math(
        self,
        user_message: str,
        history_text: str = "",
        rates_override: Optional[Dict[str, Any]] = None,
    ) -> str:
        cat_pcts, monthly_rate = self._resolve_rates(rates_override)
        combined = f"{history_text}\n{user_message}"
        amount = self._extract_rupiah_amount(user_message) or self._extract_rupiah_amount(history_text)
        if not amount or amount <= 0:
            return ""

        cat_key = self._detect_category_from_text(combined)
        pct = cat_pcts[cat_key]
        cat_label = CATEGORY_LABELS[cat_key]
        max_loan = amount * pct
        monthly_interest = max_loan * monthly_rate
        total_redeem = max_loan + monthly_interest

        pct_display = f"{pct * 100:.1f}".rstrip("0").rstrip(".")
        rate_display = f"{monthly_rate * 100:.2f}".rstrip("0").rstrip(".")

        return (
            f"Hasil Simulasi Kalkulator Resmi:\n"
            f"- Kategori Terdeteksi: {cat_label} (Plafon maksimal {pct_display}%)\n"
            f"- Nilai Taksiran: {_format_rupiah(amount)}\n"
            f"- Maksimal Pokok Pinjaman ({pct_display}%): {_format_rupiah(max_loan)}\n"
            f"- Bunga per Bulan ({rate_display}%): {_format_rupiah(monthly_interest)}\n"
            f"- Estimasi Total Tebus 1 Bulan: {_format_rupiah(total_redeem)}"
        )

    def classify_intent(self, message: str) -> str:
        low = message.lower().strip()

        # Aturan prioritas keluhan (termasuk keluhan berbentuk pertanyaan)
        complaint_keywords = [
            "kecewa", "komplain", "keluhan", "buruk", "parah", "tidak sesuai",
            "salah hitung", "kenapa bunga", "kemahalan", "dipersulit", "lama banget",
            "lapor", "penipuan", "rusak setelah", "hilang saat",
        ]
        if any(k in low for k in complaint_keywords):
            return "keluhan"

        # Pertanyaan hipotetis / simulasi gadai
        hypothetical_patterns = [
            r"\bkalau\b", r"\bjika\b", r"\bmisal\b", r"\bsimulasi\b",
            r"\bberapa\b.*(pinjaman|plafon|bunga|tebus|taksiran|cair)",
        ]
        if any(re.search(p, low) for p in hypothetical_patterns):
            return "ketentuan_gadai"

        if self.intent_pipeline is not None:
            try:
                pred = str(self.intent_pipeline.predict([message])[0])
                return pred
            except Exception:
                pass

        return "ketentuan_gadai"

    def _call_gemini(self, prompt: str, json_mode: bool = False) -> Optional[str]:
        if self.gemini_client is None:
            return None

        candidate_models = [
            "gemini-2.5-flash-lite",
            "gemini-2.5-flash",
        ]

        config = types.GenerateContentConfig(
            temperature=0.25,
            max_output_tokens=900,
            response_mime_type="application/json" if json_mode else "text/plain",
        )

        for model_name in candidate_models:
            try:
                resp = self.gemini_client.models.generate_content(
                    model=model_name,
                    contents=prompt,
                    config=config,
                )
                text = (resp.text or "").strip()
                if text:
                    return text
            except Exception:
                continue
        return None

    def _has_recent_image_context(self, hist: deque) -> Tuple[bool, Optional[Dict[str, Any]]]:
        """Periksa riwayat sesi untuk menemukan konteks barang dari unggahan foto terakhir."""
        for entry in reversed(hist):
            if entry.get("role") == "assistant" and entry.get("vision_items"):
                items = entry["vision_items"]
                if isinstance(items, list) and len(items) > 0:
                    return True, items[0]
        return False, None

    def _is_collateral_followup_detail(self, message: str, has_recent_image: bool) -> bool:
        if not has_recent_image:
            return False
        low = message.lower()
        detail_indicators = [
            "merek", "merk", "tipe", "seri", "kapasitas", "ukuran", "liter", "watt",
            "kelengkapan", "nota", "dus", "box", "kotak", "charger", "bpkb", "stnk",
            "surat", "kuitansi", "karat", "gram", "kondisi", "mulus", "lecet",
            "minus", "normal", "tahun", "ram", "rom", "gb", "inci", "inch",
        ]
        if any(ind in low for ind in detail_indicators):
            return True
        # Cek pola pengisian templat "Field: nilai" atau "Field = nilai"
        if len(re.findall(r"[:=]", message)) >= 1 and len(message.split()) >= 2:
            return True
        return False

    def _handle_collateral_followup_reestimate(
        self,
        user_message: str,
        item_ctx: Dict[str, Any],
        hist: deque,
        rates_override: Optional[Dict[str, Any]] = None,
    ) -> Tuple[str, str]:
        cat_pcts, monthly_rate = self._resolve_rates(rates_override)
        cat_key = item_ctx.get("category_key", "elektronik_rumah_tangga")
        if cat_key not in cat_pcts:
            cat_key = "elektronik_rumah_tangga"
        pct = cat_pcts[cat_key]
        cat_label = CATEGORY_LABELS[cat_key]
        pct_display = f"{pct * 100:.1f}".rstrip("0").rstrip(".")
        rate_display = f"{monthly_rate * 100:.2f}".rstrip("0").rstrip(".")

        item_name = item_ctx.get("item_name", "Barang Jaminan")
        prev_min = int(item_ctx.get("estimated_price_min", 150000))
        prev_max = int(item_ctx.get("estimated_price_max", 250000))

        prompt = (
            "Kamu adalah petugas taksir (penaksir gadai) profesional di KSP Cempaka Charta Sejahtera.\n"
            f"Sebelumnya anggota mengunggah foto barang: {item_name} (Kategori: {cat_label}).\n"
            f"Estimasi harga pasar bekas awal sebelum detail lengkap adalah {_format_rupiah(prev_min)} sampai {_format_rupiah(prev_max)}.\n"
            f"Sekarang anggota memberikan detail spesifikasi lengkap berikut:\n\"{user_message}\"\n\n"
            "Tugasmu:\n"
            "1. Tentukan kisaran harga pasar bekas wajar terbaru di Indonesia (dalam Rupiah) yang lebih spesifik dan realistis berdasarkan merek, tipe/kapasitas, kelengkapan (dus/nota/surat), dan kondisi yang disebutkan anggota.\n"
            "2. Kembalikan HANYA JSON valid dengan struktur persis berikut:\n"
            "{\n"
            '  "refined_item_name": "Nama barang lengkap dengan merek/tipe",\n'
            '  "estimated_price_min": 180000,\n'
            '  "estimated_price_max": 230000,\n'
            '  "appraisal_notes": "Penjelasan singkat 1-2 kalimat mengapa kisaran harga tersebut sesuai dengan merek, kelengkapan, dan kondisinya."\n'
            "}"
        )

        raw_json = self._call_gemini(prompt, json_mode=True)
        refined_name = item_name
        est_min = prev_min
        est_max = prev_max
        notes = "Estimasi telah disesuaikan dengan spesifikasi merek, kelengkapan, dan kondisi barang yang Anda sampaikan."

        if raw_json:
            try:
                parsed = json.loads(raw_json)
                refined_name = str(parsed.get("refined_item_name") or item_name).strip()
                p_min = int(parsed.get("estimated_price_min", 0))
                p_max = int(parsed.get("estimated_price_max", 0))
                if p_min > 0 and p_max >= p_min:
                    est_min, est_max = p_min, p_max
                if parsed.get("appraisal_notes"):
                    notes = str(parsed["appraisal_notes"]).strip()
            except Exception:
                pass

        loan_min = int(round(est_min * pct))
        loan_max = int(round(est_max * pct))
        interest_min = int(round(loan_min * monthly_rate))
        interest_max = int(round(loan_max * monthly_rate))

        reply = (
            f"**Perkiraan Nilai Taksiran Terbaru: {refined_name}**\n"
            f"- **Kategori Jaminan:** {cat_label} (Plafon maksimal {pct_display}%)\n"
            f"- **Perkiraan Nilai Taksiran Terbaru:** {_format_rupiah(est_min)} – {_format_rupiah(est_max)}\n"
            f"- **Perkiraan Pokok Pinjaman ({pct_display}%):** {_format_rupiah(loan_min)} – {_format_rupiah(loan_max)}\n"
            f"- **Estimasi Bunga per Bulan ({rate_display}%):** {_format_rupiah(interest_min)} – {_format_rupiah(interest_max)}\n\n"
            f"**Catatan Penaksir:**\n"
            f"- {notes}\n"
            f"- Nilai pencairan final akan ditetapkan oleh petugas penaksir koperasi setelah pengecekan fisik langsung di kantor cabang. "
            f"Jika sudah sesuai, Anda dapat langsung mengajukan gadai melalui menu **Ajukan Gadai**."
        )

        # Perbarui konteks item di riwayat sesi agar jika anggota menambah detail lagi tetap sinkron
        updated_item = dict(item_ctx)
        updated_item.update({
            "item_name": refined_name,
            "estimated_price_min": est_min,
            "estimated_price_max": est_max,
            "estimated_loan_min": loan_min,
            "estimated_loan_max": loan_max,
        })
        hist.append({"role": "user", "text": user_message})
        hist.append({"role": "assistant", "text": reply, "vision_items": [updated_item]})
        return reply, "vision_followup_appraisal"

    def reply(
        self,
        user_message: str,
        user_id: str = "guest",
        rates_override: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        clean_msg = (user_message or "").strip()
        if not clean_msg:
            return {
                "reply": "Halo! Silakan ketik pertanyaan seputar layanan gadai KSP Cempaka Charta Sejahtera atau unggah foto barang yang ingin ditaksir.",
                "intent": "sapaan",
                "source": "rule_empty",
            }

        hist = self._get_session(user_id)
        has_recent_image, latest_vision_item = self._has_recent_image_context(hist)

        # Cek apakah pesan ini merupakan pengisian detail lanjutan dari foto barang sebelumnya
        if has_recent_image and latest_vision_item and self._is_collateral_followup_detail(clean_msg, has_recent_image):
            reply_text, src = self._handle_collateral_followup_reestimate(
                clean_msg, latest_vision_item, hist, rates_override=rates_override
            )
            return {
                "reply": _clean_markdown_output(reply_text),
                "intent": "jenis_barang",
                "source": src,
            }

        intent = self.classify_intent(clean_msg)

        if intent == "keluhan":
            reply_text = (
                "Mohon maaf atas ketidaknyamanan yang Anda alami. Keluhan Anda telah kami catat untuk ditindaklanjuti oleh pengurus KSP Cempaka Charta Sejahtera.\n\n"
                "- Silakan sertakan **Nomor Transaksi Gadai** (jika ada) dan kronologi singkat kendala Anda.\n"
                "- Anda juga dapat menghubungi layanan pengaduan resmi kantor cabang pada jam operasional (Senin–Sabtu, 08.00–16.00 WIB) agar segera dibantu petugas."
            )
            hist.append({"role": "user", "text": clean_msg})
            hist.append({"role": "assistant", "text": reply_text})
            return {"reply": reply_text, "intent": intent, "source": "escalation_handler"}

        # Susun query pencarian RAG dengan konteks pesan sebelumnya jika pesan pendek
        search_query = clean_msg
        if len(clean_msg.split()) <= 7 and len(hist) >= 2:
            prev_user_msgs = [h["text"] for h in hist if h.get("role") == "user"]
            if prev_user_msgs:
                search_query = f"{prev_user_msgs[-1]} {clean_msg}"

        context = self.retrieve_context(search_query, top_k=4)
        history_lines = [f"{h['role'].upper()}: {h['text']}" for h in list(hist)[-6:]]
        history_text = "\n".join(history_lines) if history_lines else "(Belum ada percakapan sebelumnya)"
        math_note = self._compute_pawn_math(clean_msg, history_text, rates_override=rates_override)

        rag_prompt = (
            "Kamu adalah Asisten Virtual resmi KSP Cempaka Charta Sejahtera (layanan gadai koperasi).\n"
            "Jawab pertanyaan anggota dalam Bahasa Indonesia yang ramah, jelas, ringkas, dan akurat.\n"
            "ATURAN FORMAT WAJIB:\n"
            "- JANGAN gunakan heading markdown (#, ##, ###), garis pemisah (---), atau blok kode (```).\n"
            "- Gunakan teks tebal (**...**) untuk poin penting dan tanda hubung (-) untuk daftar.\n"
            "- Gunakan angka pasti dari Hasil Simulasi Kalkulator Resmi jika tersedia.\n\n"
            f"Basis Pengetahuan Resmi Koperasi:\n{context or '(Gunakan ketentuan umum KSP Cempaka Charta Sejahtera)'}\n\n"
            f"{math_note}\n\n"
            f"Riwayat Percakapan Terakhir:\n{history_text}\n\n"
            f"Pertanyaan Anggota:\n{clean_msg}"
        )

        llm_reply = self._call_gemini(rag_prompt, json_mode=False)
        if llm_reply:
            final_reply = _clean_markdown_output(llm_reply)
            source = "rag_gemini-2.5-flash-lite"
        else:
            if math_note:
                final_reply = _clean_markdown_output(
                    f"Berikut hasil simulasi perhitungan gadai berdasarkan ketentuan KSP Cempaka Charta Sejahtera:\n\n{math_note}\n\n"
                    "- Perhitungan di atas merupakan estimasi awal dan dapat menyesuaikan hasil pengecekan fisik oleh petugas penaksir."
                )
            elif context:
                final_reply = _clean_markdown_output(
                    f"Berdasarkan ketentuan resmi KSP Cempaka Charta Sejahtera:\n\n- {context.splitlines()[0]}"
                )
            else:
                final_reply = (
                    "Terima kasih telah menghubungi KSP Cempaka Charta Sejahtera. "
                    "Kami melayani gadai dengan plafon hingga 85% untuk emas, 80% untuk gadget & motor, 75% untuk sepeda, dan 70% untuk elektronik rumah tangga dengan bunga 2,5% per bulan."
                )
            source = "fallback_local"

        hist.append({"role": "user", "text": clean_msg})
        hist.append({"role": "assistant", "text": final_reply})
        return {
            "reply": final_reply,
            "intent": intent,
            "source": source,
        }

    def analyze_collateral_images(
        self,
        images: List[Tuple[bytes, str, str]],
        user_message: str = "",
        user_id: str = "guest",
        rates_override: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        cat_pcts, monthly_rate = self._resolve_rates(rates_override)
        hist = self._get_session(user_id)

        if self.gemini_client is None:
            fallback_reply = (
                "Layanan analisis foto sedang dalam mode offline karena API Key belum terkonfigurasi. "
                "Silakan ketik jenis barang, merek, dan perkiraan harga barang Anda agar saya bantu hitung simulasi pinjamannya."
            )
            return {
                "intent": "jenis_barang",
                "source": "vision_offline",
                "items": [],
                "followup_template": "",
                "reply": fallback_reply,
            }

        vision_prompt = (
            "Kamu adalah petugas penaksir (appraisal) barang jaminan gadai di KSP Cempaka Charta Sejahtera Indonesia.\n"
            "Analisis foto barang yang diunggah anggota dan kembalikan HANYA JSON valid dengan struktur berikut:\n"
            "{\n"
            '  "items": [\n'
            "    {\n"
            '      "item_name": "Nama barang yang terlihat (misal: Rice Cooker / Smartphone / Cincin Emas)",\n'
            '      "category_key": "pilih salah satu: emas | elektronik_gadget | kendaraan_motor | sepeda | elektronik_rumah_tangga",\n'
            '      "visual_condition": "Deskripsi singkat kondisi fisik yang tampak pada foto (1 kalimat)",\n'
            '      "estimated_price_min": 150000,\n'
            '      "estimated_price_max": 250000,\n'
            '      "follow_up_fields": ["Merek & Tipe lengkap", "Kapasitas / Ukuran / Spesifikasi", "Kelengkapan (dus/nota/charger) & kondisi fungsi"]\n'
            "    }\n"
            "  ]\n"
            "}\n"
            "Pastikan estimated_price_min dan estimated_price_max adalah bilangan bulat Rupiah harga bekas wajar di Indonesia."
        )
        if user_message.strip():
            vision_prompt += f"\nCatatan tambahan dari anggota: {user_message.strip()}"

        contents: List[Any] = [vision_prompt]
        for raw_bytes, mime_type, _filename in images:
            opt_bytes, opt_mime = _compress_image_bytes(raw_bytes, mime_type)
            contents.append(types.Part.from_bytes(data=opt_bytes, mime_type=opt_mime))

        candidate_models = [
            "gemini-2.5-flash-lite",
            "gemini-2.5-flash",
        ]
        config = types.GenerateContentConfig(
            temperature=0.2,
            max_output_tokens=900,
            response_mime_type="application/json",
        )

        raw_response: Optional[str] = None
        used_model = candidate_models[0]
        for model_name in candidate_models:
            try:
                resp = self.gemini_client.models.generate_content(
                    model=model_name,
                    contents=contents,
                    config=config,
                )
                txt = (resp.text or "").strip()
                if txt:
                    raw_response = txt
                    used_model = model_name
                    break
            except Exception:
                continue

        if not raw_response:
            busy_reply = (
                "Maaf, layanan analisis gambar sedang mengalami kendala koneksi sesaat. "
                "Silakan kirim ulang foto Anda atau sebutkan nama beserta merek barang di kolom chat agar langsung saya bantu hitungkan estimasinya."
            )
            return {
                "intent": "jenis_barang",
                "source": "vision_error",
                "items": [],
                "followup_template": "",
                "reply": busy_reply,
            }

        parsed_items: List[Dict[str, Any]] = []
        try:
            data = json.loads(raw_response)
            raw_items = data.get("items") if isinstance(data, dict) else []
            if isinstance(raw_items, list):
                for idx, it in enumerate(raw_items, start=1):
                    if not isinstance(it, dict):
                        continue
                    cat_key = str(it.get("category_key") or "elektronik_rumah_tangga").strip()
                    if cat_key not in cat_pcts:
                        cat_key = self._detect_category_from_text(str(it.get("item_name", "")))
                    pct = cat_pcts[cat_key]
                    est_min = max(10000, int(it.get("estimated_price_min") or 100000))
                    est_max = max(est_min, int(it.get("estimated_price_max") or est_min))
                    loan_min = int(round(est_min * pct))
                    loan_max = int(round(est_max * pct))
                    f_fields = it.get("follow_up_fields")
                    if not isinstance(f_fields, list) or not f_fields:
                        f_fields = ["Merek & Tipe lengkap", "Spesifikasi / Ukuran", "Kelengkapan & kondisi fungsi"]

                    parsed_items.append({
                        "item_number": idx,
                        "item_name": str(it.get("item_name") or "Barang Jaminan").strip(),
                        "category_key": cat_key,
                        "category_label": CATEGORY_LABELS[cat_key],
                        "visual_condition": str(it.get("visual_condition") or "Kondisi fisik tampak cukup baik.").strip(),
                        "estimated_price_min": est_min,
                        "estimated_price_max": est_max,
                        "estimated_loan_min": loan_min,
                        "estimated_loan_max": loan_max,
                        "max_loan_percentage": pct,
                        "follow_up_fields": [str(x) for x in f_fields],
                    })
        except Exception:
            parsed_items = []

        if not parsed_items:
            parsed_items = [{
                "item_number": 1,
                "item_name": "Barang Jaminan",
                "category_key": "elektronik_rumah_tangga",
                "category_label": CATEGORY_LABELS["elektronik_rumah_tangga"],
                "visual_condition": "Foto diterima, namun detail spesifikasi barang belum terbaca penuh.",
                "estimated_price_min": 150000,
                "estimated_price_max": 300000,
                "estimated_loan_min": int(round(150000 * cat_pcts["elektronik_rumah_tangga"])),
                "estimated_loan_max": int(round(300000 * cat_pcts["elektronik_rumah_tangga"])),
                "max_loan_percentage": cat_pcts["elektronik_rumah_tangga"],
                "follow_up_fields": ["Merek & Tipe lengkap", "Spesifikasi / Ukuran", "Kelengkapan & kondisi fungsi"],
            }]

        reply_blocks: List[str] = []
        template_blocks: List[str] = []

        for item in parsed_items:
            pct_display = f"{item['max_loan_percentage'] * 100:.1f}".rstrip("0").rstrip(".")
            block = (
                f"**Hasil Identifikasi Awal: {item['item_name']}**\n"
                f"- **Kategori Jaminan:** {item['category_label']} (Plafon maksimal {pct_display}%)\n"
                f"- **Kondisi Visual:** {item['visual_condition']}\n"
                f"- **Perkiraan Nilai Taksiran Awal:** {_format_rupiah(item['estimated_price_min'])} – {_format_rupiah(item['estimated_price_max'])}\n"
                f"- **Perkiraan Pokok Pinjaman ({pct_display}%):** {_format_rupiah(item['estimated_loan_min'])} – {_format_rupiah(item['estimated_loan_max'])}"
            )
            reply_blocks.append(block)

            t_lines = [f"**Detail {item['item_name']}**"] + [f"- {f}: " for f in item["follow_up_fields"]]
            template_blocks.append("\n".join(t_lines))

        followup_template = "\n\n".join(template_blocks)
        full_reply = (
            "\n\n".join(reply_blocks)
            + "\n\n"
            + "**Lengkapi Detail untuk Estimasi Lebih Akurat**\n"
            + "Salin dan isi detail berikut di balasan chat agar saya hitung ulang perkiraan harga yang lebih spesifik:\n"
            + f"{followup_template}"
        )
        full_reply = _clean_markdown_output(full_reply)

        hist.append({"role": "user", "text": user_message or "[Mengunggah foto barang jaminan]"})
        hist.append({"role": "assistant", "text": full_reply, "vision_items": parsed_items})

        return {
            "intent": "jenis_barang",
            "source": f"vision_{used_model}",
            "items": parsed_items,
            "followup_template": followup_template,
            "reply": full_reply,
        }