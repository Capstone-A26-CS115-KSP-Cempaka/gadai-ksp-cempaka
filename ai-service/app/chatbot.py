import hashlib
import json
import os
import re
import time
from collections import OrderedDict
from pathlib import Path
from typing import Literal
import numpy as np
import joblib
import pandas as pd
import faiss
from dotenv import load_dotenv
from pydantic import BaseModel, Field
from sklearn.feature_extraction.text import TfidfVectorizer

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

try:
    from google import genai
    from google.genai import types
    HAS_GENAI = True
except ImportError:
    HAS_GENAI = False

MODEL_PATH = BASE_DIR / "models" / "intent_model.joblib"
CACHE_PATH = BASE_DIR / "models" / "vector_cache.npz"
DATA_DIR = BASE_DIR / "data" / "asisten"

DEFAULT_RATES_CONFIG = {
    "emas": {"pct": 0.85, "label": "Perhiasan Emas"},
    "elektronik_gadget": {"pct": 0.80, "label": "Laptop / Smartphone / Motor"},
    "sepeda": {"pct": 0.75, "label": "Sepeda"},
    "elektronik_rumah_tangga": {"pct": 0.70, "label": "Elektronik Rumah Tangga"},
    "umum": {"pct": 0.80, "label": "Standar / Kategori Umum"},
    "monthly_interest_rate": float(os.getenv("PAWN_MONTHLY_RATE", "0.02")),
}

AllowedCategoryKey = Literal[
    "emas",
    "elektronik_gadget",
    "sepeda",
    "elektronik_rumah_tangga",
    "bukan_barang_gadai",
]


def clean_text(text: str) -> str:
    text = str(text).lower().strip()
    text = re.sub(r"[^a-z0-9\s\?\-]", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def format_rupiah(amount: float | int) -> str:
    return f"Rp{int(round(amount)):,}".replace(",", ".")


class SingleCollateralItem(BaseModel):
    category_key: AllowedCategoryKey = Field(
        description=(
            "Pilih TEPAT SATU dari: 'emas', 'elektronik_gadget', 'sepeda', 'elektronik_rumah_tangga', "
            "atau 'bukan_barang_gadai'."
        )
    )
    item_name: str = Field(
        description=(
            "Nama umum barang dan merek jika tulisan/logo merek terlihat jelas. "
            "Jangan mengarang seri spesifik jika tidak terlihat."
        )
    )
    visual_condition: str = Field(
        description=(
            "1 kalimat singkat dan natural tentang kondisi fisik utama yang relevan untuk gadai "
            "(misal: 'Bodi tampak utuh dan bersih'). Hindari detail remeh seperti stiker atau aksesori."
        )
    )
    follow_up_fields: list[str] = Field(
        description=(
            "3 poin isian singkat spesifik untuk jenis barang ini agar anggota mudah melengkapi data di Cek Barang "
            "(contoh: ['Merek & Tipe lengkap', 'Kapasitas / Spesifikasi utama', 'Kelengkapan & kondisi fungsi'])."
        )
    )


class MultiVisualAppraisalSchema(BaseModel):
    items: list[SingleCollateralItem] = Field(
        description="Daftar barang fisik yang terlihat di foto (pisahkan tiap barang menjadi elemen tersendiri)."
    )
    rejection_reason: str = Field(
        description="Alasan singkat jika tidak ada barang valid yang bisa digadaikan; kosongkan jika valid."
    )


class KSPAssistant:
    MAX_ACTIVE_SESSIONS = 500

    def __init__(self, rates_config: dict | None = None):
        self.intent_model = joblib.load(MODEL_PATH)
        api_key = os.getenv("GEMINI_API_KEY", "").strip()
        self.gemini_client = (
            genai.Client(api_key=api_key) if (HAS_GENAI and api_key) else None
        )
        self.embedding_mode = "none"
        self.chat_histories: OrderedDict[str, list[dict]] = OrderedDict()

        base_cfg = rates_config or DEFAULT_RATES_CONFIG
        self.rates = {
            k: (dict(v) if isinstance(v, dict) else v)
            for k, v in base_cfg.items()
        }

        self.knowledge_chunks = self._load_knowledge_base()
        self.faiss_index = None
        self.fallback_vectorizer = None
        self._build_vector_store()

    def _get_history(self, user_id: str) -> list[dict]:
        if user_id not in self.chat_histories:
            if len(self.chat_histories) >= self.MAX_ACTIVE_SESSIONS:
                self.chat_histories.popitem(last=False)
            self.chat_histories[user_id] = []
        else:
            self.chat_histories.move_to_end(user_id)
        return self.chat_histories[user_id]

    def _resolve_effective_rates(self, rates_override: dict | None = None) -> dict:
        effective = {
            k: (dict(v) if isinstance(v, dict) else v)
            for k, v in self.rates.items()
        }
        if not rates_override:
            return effective

        m_rate = rates_override.get("monthly_interest_rate")
        if m_rate is not None and 0.001 <= float(m_rate) <= 0.20:
            effective["monthly_interest_rate"] = float(m_rate)

        cat_pcts = rates_override.get("category_percentages")
        if isinstance(cat_pcts, dict):
            for k, v in cat_pcts.items():
                if k in effective and isinstance(effective[k], dict) and 0.10 <= float(v) <= 1.00:
                    effective[k]["pct"] = float(v)
        return effective

    def _load_knowledge_base(self) -> list[dict]:
        chunks = []

        md_path = DATA_DIR / "ketentuan_gadai.md"
        if md_path.exists():
            raw_md = md_path.read_text(encoding="utf-8")
            raw_md = re.sub(r"<!--.*?-->", "", raw_md, flags=re.DOTALL)
            sections = re.split(r"\n(?=#{1,3}\s)", raw_md)
            for sec in sections:
                sec_clean = sec.strip()
                if len(sec_clean) > 20:
                    chunks.append({"sumber": "ketentuan_gadai.md", "konten": sec_clean})

        faq_path = DATA_DIR / "faq_cadangan.csv"
        if faq_path.exists():
            df_faq = pd.read_csv(faq_path)
            if "status" in df_faq.columns:
                df_faq = df_faq[df_faq["status"].astype(str).str.strip() == "final_tim"]

            for _, row in df_faq.iterrows():
                q_val = str(row["pertanyaan"]).strip()
                a_val = str(row["jawaban"]).strip()
                rujukan = str(row.get("rujukan", "")).strip()
                if q_val and a_val and q_val != "nan" and a_val != "nan":
                    ref_tag = f" ({rujukan})" if rujukan and rujukan != "nan" else ""
                    chunks.append({
                        "sumber": f"faq_cadangan.csv{ref_tag}",
                        "konten": f"Pertanyaan: {q_val}\nJawaban: {a_val}",
                    })

        return chunks

    def _embed_texts(self, texts: list[str]) -> np.ndarray | None:
        if not self.gemini_client:
            return None
        try:
            res = self.gemini_client.models.embed_content(
                model="gemini-embedding-001",
                contents=texts,
                config=types.EmbedContentConfig(output_dimensionality=768),
            )
            vectors = np.array([e.values for e in res.embeddings], dtype="float32")
            faiss.normalize_L2(vectors)
            return vectors
        except Exception:
            return None

    def _build_vector_store(self):
        if not self.knowledge_chunks:
            return

        docs = [c["konten"] for c in self.knowledge_chunks]
        docs_hash = hashlib.sha256("\n---\n".join(docs).encode("utf-8")).hexdigest()
        vectors = None

        if CACHE_PATH.exists():
            try:
                cached = np.load(CACHE_PATH)
                cached_hash = str(cached["docs_hash"]) if "docs_hash" in cached else ""
                if len(cached["vectors"]) == len(docs) and cached_hash == docs_hash:
                    vectors = cached["vectors"].astype("float32")
            except Exception:
                vectors = None

        if vectors is None:
            vectors = self._embed_texts(docs)
            if vectors is not None:
                np.savez_compressed(
                    CACHE_PATH,
                    vectors=vectors,
                    docs_hash=np.array(docs_hash),
                )

        if vectors is not None:
            dim = vectors.shape[1]
            self.faiss_index = faiss.IndexFlatIP(dim)
            self.faiss_index.add(vectors)
            self.embedding_mode = "gemini_embedding_faiss"
        else:
            self.fallback_vectorizer = TfidfVectorizer(ngram_range=(1, 2))
            mat = self.fallback_vectorizer.fit_transform([clean_text(d) for d in docs])
            dense_mat = mat.toarray().astype("float32")
            faiss.normalize_L2(dense_mat)
            self.faiss_index = faiss.IndexFlatIP(dense_mat.shape[1])
            self.faiss_index.add(dense_mat)
            self.embedding_mode = "local_dense_faiss"

    def retrieve_context(self, query: str, top_k: int = 4) -> str:
        if self.faiss_index is None or not self.knowledge_chunks:
            return "Dokumen ketentuan gadai belum tersedia."

        q_vec = None
        if self.embedding_mode == "gemini_embedding_faiss":
            q_vec = self._embed_texts([query])

        if q_vec is None:
            if self.fallback_vectorizer is None:
                docs = [c["konten"] for c in self.knowledge_chunks]
                self.fallback_vectorizer = TfidfVectorizer(ngram_range=(1, 2))
                mat = self.fallback_vectorizer.fit_transform([clean_text(d) for d in docs])
                dense_mat = mat.toarray().astype("float32")
                faiss.normalize_L2(dense_mat)
                self.faiss_index = faiss.IndexFlatIP(dense_mat.shape[1])
                self.faiss_index.add(dense_mat)
                self.embedding_mode = "local_dense_faiss"

            q_mat = self.fallback_vectorizer.transform([clean_text(query)])
            q_vec = q_mat.toarray().astype("float32")
            faiss.normalize_L2(q_vec)

        scores, indices = self.faiss_index.search(q_vec, top_k)
        hasil = []
        for score, idx in zip(scores[0], indices[0]):
            if idx != -1 and score > 0.12:
                item = self.knowledge_chunks[idx]
                hasil.append(f"[{item['sumber']}]\n{item['konten']}")

        return "\n\n---\n\n".join(hasil) if hasil else self.knowledge_chunks[0]["konten"]

    def classify_intent(
        self,
        user_message: str,
        user_id: str | None = None,
        has_transaction_context: bool = False,
    ) -> str:
        cleaned = clean_text(user_message)
        intent = self.intent_model.predict([cleaned])[0]

        is_hypothetical_question = bool(
            re.search(
                r"\b(?:kalau|kalo|jika|misal|misalnya|seandainya|apa\s+yang\s+terjadi)\b",
                cleaned,
            )
        )

        explicit_complaint_patterns = [
            r"\b(?:udah|sudah)\s+(?:transfer|tf|bayar|lunas).*(?:belum\s+berubah|masih\s+belum|belum\s+masuk|belum\s+tercatat|nyangkut|pending)\b",
            r"\b(?:sudah|udah)\s+bayar.*(?:masih\s+dibilang\s+nunggak|belum\s+lunas)\b",
            r"\bstatus\s+(?:masih\s+)?belum\s+berubah\b",
            r"\b(?:komplain|keluhan|kecewa|salah\s+hitung|tagihan\s+salah|bunga\s+salah|bukti\s+transfer.*ditolak|lama\s+banget\s+balas)\b",
        ]
        if any(re.search(pat, cleaned) for pat in explicit_complaint_patterns):
            return "keluhan"

        ambiguous_complaint_pattern = r"\b(?:error|gagal\s+bayar|tidak\s+sesuai)\b"
        if not is_hypothetical_question and re.search(ambiguous_complaint_pattern, cleaned):
            return "keluhan"

        is_detail_followup = bool(
            re.search(r"\b(?:merek|merk|tipe|ram|rom|kelengkapan|kondisi|kapasitas|liter|normal|minus|dus|charger)\b", cleaned)
        )
        if user_id:
            hist = self._get_history(user_id)
            if hist and "[Mengirim" in hist[-2]["text"] and is_detail_followup:
                return "jenis_barang"

        if intent == "keluhan" and is_hypothetical_question:
            intent = "cara_tebus" if any(k in cleaned for k in ["nebus", "tebus"]) else "ketentuan_gadai"

        if intent == "cara_tebus" and not any(k in cleaned for k in ["nebus", "tebus", "pelunasan", "lunas"]):
            intent = "ketentuan_gadai"

        is_personal_query = bool(re.search(r"\b(?:saya|aku|punyaku|milik\s+saya)\b", cleaned))
        is_tebus_or_bill = any(k in cleaned for k in ["nebus", "tebus", "biaya tebus", "tagihan", "pelunasan"])

        if is_personal_query and is_tebus_or_bill and has_transaction_context:
            return "status_transaksi"

        is_simulation_or_rules = any(
            kw in cleaned
            for kw in [
                "total berapa", "total bayar", "bunganya berapa", "bunga per bulan",
                "simulasi", "hitung", "maksimal", "minimal", "pinjaman", "taksiran",
                "nebus", "tebus", "biaya tebus", "bulan ke"
            ]
        )
        if intent == "status_transaksi" and is_simulation_or_rules and not is_personal_query:
            return "cara_tebus" if any(k in cleaned for k in ["nebus", "tebus"]) else "ketentuan_gadai"

        if user_id and len(cleaned.split()) <= 6:
            hist = self._get_history(user_id)
            if hist and intent == "di_luar_konteks":
                prev_user = hist[-2]["text"]
                intent = self.intent_model.predict([clean_text(f"{prev_user} {user_message}")])[0]

        return intent

    def _extract_nominals(self, text: str) -> list[float]:
        nominals = []
        for m in re.finditer(r"(\d+(?:[.,]\d+)?)\s*(?:juta|jt)\b", text.lower()):
            val = float(m.group(1).replace(",", ".")) * 1_000_000
            if val >= 50_000:
                nominals.append(val)
        for m in re.finditer(r"(\d+(?:[.,]\d+)?)\s*(?:ribu|rb)\b", text.lower()):
            val = float(m.group(1).replace(",", ".")) * 1_000
            if val >= 50_000:
                nominals.append(val)
        return nominals

    def _match_item_category(self, text: str, effective_rates: dict) -> tuple[float, str] | None:
        t = text.lower()
        if re.search(r"\b(?:perhiasan\s+)?emas\b|\bkalung\b|\bcincin\b|\bgelang\b|\bliontin\b|\banting\b", t):
            cfg = effective_rates["emas"]
            return cfg["pct"], cfg["label"]
        if re.search(r"\bsepeda\b", t) and "motor" not in t:
            cfg = effective_rates["sepeda"]
            return cfg["pct"], cfg["label"]
        if re.search(r"\btv\b|\bkulkas\b|\bkompor\b|\bkipas\b|\bac\b|\brice cooker\b|\bdispenser\b", t):
            cfg = effective_rates["elektronik_rumah_tangga"]
            return cfg["pct"], cfg["label"]
        if re.search(r"\blaptop\b|\bhp\b|\bhandphone\b|\bsmartphone\b|\bmotor\b|\bsepeda motor\b", t):
            cfg = effective_rates["elektronik_gadget"]
            return cfg["pct"], cfg["label"]
        return None

    def _detect_item_pct(
        self,
        user_message: str,
        history_text: str,
        use_history: bool,
        effective_rates: dict,
    ) -> tuple[float, str]:
        current_match = self._match_item_category(user_message, effective_rates)
        if current_match:
            return current_match

        if use_history and history_text != "(Belum ada percakapan sebelumnya)":
            hist_match = self._match_item_category(history_text, effective_rates)
            if hist_match:
                return hist_match

        cfg = effective_rates["umum"]
        return cfg["pct"], cfg["label"]

    def _compute_pawn_math(
        self,
        user_message: str,
        history_text: str,
        rates_override: dict | None = None,
    ) -> str:
        msg_low = user_message.lower()
        nominals = self._extract_nominals(msg_low)

        from_history = False
        if not nominals and history_text != "(Belum ada percakapan sebelumnya)":
            hist_nominals = self._extract_nominals(history_text)
            if hist_nominals:
                nominals = [hist_nominals[-1]]
                from_history = True

        if not nominals:
            return ""

        effective_rates = self._resolve_effective_rates(rates_override)
        m_bulan = re.search(r"bulan\s*(?:ke[-\s]*)?(\d+)|(\d+)\s*bulan", msg_low)
        bulan = int(m_bulan.group(1) or m_bulan.group(2)) if m_bulan else 1
        pct, item_label = self._detect_item_pct(
            user_message,
            history_text,
            use_history=from_history,
            effective_rates=effective_rates,
        )
        pct_int = int(round(pct * 100))
        monthly_rate = effective_rates["monthly_interest_rate"]
        rate_pct_str = f"{monthly_rate * 100:g}%"

        lines = ["HASIL KALKULATOR PASTI (WAJIB TAMPILKAN ANGKA INI):"]

        if len(nominals) >= 2:
            total_taksiran = sum(nominals)
            total_max_loan = total_taksiran * pct
            total_bunga_max = total_max_loan * monthly_rate
            total_bunga_pokok = total_taksiran * monthly_rate
            lines.append(f"- Nasabah menyebut {len(nominals)} barang dengan nominal: {', '.join(format_rupiah(n) for n in nominals)} (Total: {format_rupiah(total_taksiran)}).")
            lines.append(f"- Catatan: 1 transaksi gadai hanya untuk 1 barang, jadi dibuat {len(nominals)} transaksi terpisah.")
            lines.append(f"- Jika nominal tersebut adalah **Nilai Taksiran** ({pct_int}% — {item_label}):")
            for idx, n in enumerate(nominals, 1):
                mx = n * pct
                lines.append(f"  * Barang {idx} (taksiran {format_rupiah(n)}): pinjaman maks ({pct_int}%) = {format_rupiah(mx)}, bunga {rate_pct_str}/bln = {format_rupiah(mx * monthly_rate)}/bulan.")
            lines.append(f"  * Gabungan seluruh barang (pinjaman maksimal {pct_int}%): total pinjaman {format_rupiah(total_max_loan)}, total bunga = {format_rupiah(total_bunga_max)}/bulan.")
            lines.append(f"- Jika nominal tersebut adalah **Pokok Pinjaman yang disetujui**: total pokok {format_rupiah(total_taksiran)}, total bunga {rate_pct_str}/bln = {format_rupiah(total_bunga_pokok)}/bulan.")
        else:
            nominal = nominals[0]
            max_loan = nominal * pct
            min_loan = max_loan * 0.90
            bunga_pokok = nominal * monthly_rate
            total_bunga_pokok = bunga_pokok * bulan
            tebus_pokok = nominal + total_bunga_pokok

            bunga_max = max_loan * monthly_rate
            total_bunga_max = bunga_max * bulan
            tebus_max = max_loan + total_bunga_max

            sumber_note = " (diambil dari percakapan sebelumnya)" if from_history else ""
            lines.append(f"- Nominal acuan{sumber_note}: {format_rupiah(nominal)} | Durasi tebus: {bulan} bulan | Acuan kategori: {pct_int}% ({item_label}).")
            lines.append(f"- Skenario A — Jika {format_rupiah(nominal)} adalah **Pokok Pinjaman yang disetujui**:")
            lines.append(f"  * Bunga per bulan ({rate_pct_str}): {format_rupiah(bunga_pokok)}/bulan")
            lines.append(f"  * Total bunga selama {bulan} bulan: {format_rupiah(total_bunga_pokok)}")
            lines.append(f"  * Total biaya tebus pada bulan ke-{bulan} (pokok + bunga belum dibayar, tanpa denda): {format_rupiah(tebus_pokok)}")
            lines.append(f"- Skenario B — Jika {format_rupiah(nominal)} adalah **Nilai Taksiran Barang** ({pct_int}% — {item_label}):")
            lines.append(f"  * Pinjaman maksimal ({pct_int}% dari taksiran): {format_rupiah(max_loan)} | Pinjaman minimal (90% dari maks): {format_rupiah(min_loan)}")
            lines.append(f"  * Jika ambil pinjaman maksimal {format_rupiah(max_loan)}: bunga = {format_rupiah(bunga_max)}/bulan, total tebus di bulan ke-{bulan} = {format_rupiah(tebus_max)}")

        return "\n".join(lines)

    def _format_history(self, user_id: str) -> str:
        history = self._get_history(user_id)[-6:]
        if not history:
            return "(Belum ada percakapan sebelumnya)"
        lines = []
        for turn in history:
            role = "Nasabah" if turn["role"] == "user" else "CS KSP Cempaka"
            lines.append(f"{role}: {turn['text']}")
        return "\n".join(lines)

    def _call_gemini(self, prompt: str) -> tuple[str | None, str]:
        if not self.gemini_client:
            return None, "no_api_key"

        candidate_models = [
            "gemini-3.5-flash-lite",
            "gemini-3.8-flash",
            "gemini-3.1-flash-lite",
        ]
        last_err = ""
        for model_name in candidate_models:
            for attempt in range(2):
                try:
                    response = self.gemini_client.models.generate_content(
                        model=model_name,
                        contents=prompt,
                        config=types.GenerateContentConfig(
                            temperature=0.35,
                            max_output_tokens=750,
                        ),
                    )
                    if response.text:
                        return response.text.strip(), model_name
                except Exception as e:
                    err_str = str(e)
                    last_err = f"{model_name}: {type(e).__name__}"
                    if "503" in err_str and attempt == 0:
                        time.sleep(0.8)
                        continue
                    break
        return None, last_err

    def _synthesize_natural_fallback(self, context: str, math_note: str) -> str:
        blocks = [b.strip() for b in context.split("---") if b.strip()]
        extracted_points = []
        for b in blocks[:2]:
            cleaned_b = re.sub(r"^\[.*?\]\s*", "", b).strip()
            if "Jawaban:" in cleaned_b:
                ans = cleaned_b.split("Jawaban:", 1)[1].strip()
                extracted_points.append(ans)
            else:
                lines = [ln.strip() for ln in cleaned_b.splitlines() if ln.strip() and not ln.strip().startswith("#")]
                if lines:
                    extracted_points.append(" ".join(lines[:3]))

        unique_points = list(dict.fromkeys(extracted_points))
        body = "\n".join(f"- {pt}" for pt in unique_points)

        clean_math = ""
        if math_note:
            math_lines = [ln for ln in math_note.splitlines()[1:]]
            clean_math = "\n\n**Rincian Simulasi Perhitungan:**\n" + "\n".join(math_lines)

        return (
            "Halo! Berikut informasi dari KSP Cempaka Charta Sejahtera terkait pertanyaan Anda:\n\n"
            f"{body}{clean_math}\n\n"
            "Kalau ada bagian yang ingin ditanyakan atau dihitung ulang dengan nominal lain, beri tahu saya ya!"
        )

    def _record_turn(self, user_id: str, user_msg: str, bot_reply: str):
        hist = self._get_history(user_id)
        hist.append({"role": "user", "text": user_msg})
        hist.append({"role": "assistant", "text": bot_reply})
        if len(hist) > 12:
            self.chat_histories[user_id] = hist[-12:]

    def analyze_collateral_images(
        self,
        images: list[tuple[bytes, str]],
        user_id: str,
        user_message: str = "",
        rates_override: dict | None = None,
    ) -> dict:
        """
        Mengidentifikasi jenis, kategori, kondisi fisik, dan template spesifikasi barang dari 1–4 foto.
        Tidak menebak harga/pinjaman secara mandiri agar nilai resmi tetap mengikuti master data Cek Barang backend.
        """
        if not user_id or not str(user_id).strip():
            raise ValueError("user_id wajib diisi dan tidak boleh kosong.")

        user_id = str(user_id).strip()
        user_note = user_message.strip()

        if not self.gemini_client:
            return {
                "intent": "jenis_barang",
                "source": "vision_unavailable",
                "items": [],
                "followup_template": "",
                "reply": (
                    "Maaf, pengecekan foto otomatis sedang tidak tersedia. "
                    "Anda bisa langsung membuka menu **Cek Barang** di aplikasi atau menuliskan nama serta spesifikasi barangnya di sini ya!"
                ),
            }

        vision_prompt = f"""Identifikasi semua barang fisik pada {len(images)} foto ini untuk pengecekan awal jaminan KSP Cempaka Charta Sejahtera.
Catatan anggota: "{user_note if user_note else '-'}"

Aturan singkat:
1. Kenali bentuk alat dengan tepat (misal: tabung/oval tutup berengsel + tombol Cook/Warm = Rice Cooker, bukan dispenser). Jangan mengarang seri/tipe jika tidak terlihat jelas.
2. `visual_condition`: 1 kalimat ringkas soal kondisi fisik utama (bodi/layar). Abaikan stiker atau aksesori tidak relevan.
3. `category_key` wajib salah satu dari: 'emas', 'elektronik_gadget', 'sepeda', 'elektronik_rumah_tangga', atau 'bukan_barang_gadai' (jika selfie/meme/screenshot)."""

        contents_payload = [
            types.Part.from_bytes(data=img_bytes, mime_type=mime_type)
            for img_bytes, mime_type in images
        ]
        contents_payload.append(vision_prompt)

        candidate_models = [
            "gemini-3.5-flash-lite",
            "gemini-3.1-flash-lite",
            "gemini-3.8-flash",
        ]

        parsed_data = None
        model_used = ""
        last_err = ""

        for model_name in candidate_models:
            try:
                response = self.gemini_client.models.generate_content(
                    model=model_name,
                    contents=contents_payload,
                    config=types.GenerateContentConfig(
                        response_mime_type="application/json",
                        response_schema=MultiVisualAppraisalSchema,
                        temperature=0.0,
                        max_output_tokens=450,
                    ),
                )
                if response.text:
                    parsed_data = json.loads(response.text)
                    model_used = model_name
                    break
            except Exception as e:
                last_err = f"{model_name}: {type(e).__name__}"

        if not parsed_data:
            return {
                "intent": "jenis_barang",
                "source": f"vision_error ({last_err})",
                "items": [],
                "followup_template": "",
                "reply": (
                    "Maaf, sistem sedang sibuk memproses foto tersebut. "
                    "Silakan buka menu **Cek Barang** di aplikasi untuk memilih kategori barang secara langsung, atau tuliskan nama barangnya di sini ya."
                ),
            }

        effective_rates = self._resolve_effective_rates(rates_override)
        valid_categories = {"emas", "elektronik_gadget", "sepeda", "elektronik_rumah_tangga"}

        raw_items = parsed_data.get("items", [])
        valid_items = [
            it for it in raw_items
            if it.get("category_key") in valid_categories
        ]

        if not valid_items:
            alasan = parsed_data.get("rejection_reason", "").strip()
            detail_alasan = f" ({alasan})" if alasan else ""
            reply_invalid = (
                f"Maaf, foto yang dikirim belum dapat diproses sebagai jaminan gadai{detail_alasan}. "
                "Pastikan foto menampilkan fisik barang seperti laptop, HP, kendaraan, elektronik rumah tangga, atau perhiasan emas dengan jelas ya."
            )
            self._record_turn(user_id, f"[Mengirim {len(images)} Foto] {user_note}".strip(), reply_invalid)
            return {
                "intent": "jenis_barang",
                "source": f"vision_rejected_{model_used}",
                "items": [],
                "followup_template": "",
                "reply": reply_invalid,
            }

        items_output = []
        detail_sections = []
        template_blocks = []

        for idx, item in enumerate(valid_items, 1):
            cat_key = item["category_key"]
            cat_cfg = effective_rates.get(cat_key, effective_rates["umum"])
            pct = cat_cfg["pct"]
            pct_int = int(round(pct * 100))

            fields_list = item.get("follow_up_fields") or [
                "Merek & Tipe lengkap",
                "Kapasitas / Spesifikasi utama",
                "Kelengkapan & kondisi fungsi (normal/minus)",
            ]

            items_output.append({
                "item_number": idx,
                "item_name": item["item_name"],
                "category_key": cat_key,
                "category_label": cat_cfg["label"],
                "visual_condition": item["visual_condition"],
                "max_loan_percentage": pct,
                "follow_up_fields": fields_list,
            })

            prefix_judul = (
                f"### Barang {idx}: {item['item_name']}"
                if len(valid_items) > 1
                else f"### Hasil Identifikasi Awal: {item['item_name']}"
            )
            detail_sections.append(
                f"{prefix_judul}\n"
                f"- **Kategori Jaminan:** {cat_cfg['label']} (plafon maksimal {pct_int}% dari nilai taksiran)\n"
                f"- **Kondisi Terlihat:** {item['visual_condition']}"
            )

            header_tpl = (
                f"[Barang {idx}: {item['item_name']}]"
                if len(valid_items) > 1
                else f"[Detail {item['item_name']}]"
            )
            field_lines = "\n".join(f"- {fld}: " for fld in fields_list)
            template_blocks.append(f"{header_tpl}\n{field_lines}")

        followup_template_str = "\n\n".join(template_blocks)
        multi_tx_note = (
            f"\n*Catatan: Karena terdeteksi {len(valid_items)} barang berbeda, pengajuan dibuat dalam {len(valid_items)} transaksi terpisah (1 transaksi untuk 1 barang).*\n"
            if len(valid_items) > 1
            else "\n"
        )

        intro_text = (
            f"Halo! Saya mendeteksi **{len(valid_items)} barang** dari foto yang Anda kirimkan:\n\n"
            if len(valid_items) > 1
            else "Halo! Berikut hasil identifikasi awal dari foto barang yang Anda kirimkan:\n\n"
        )

        reply_text = (
            intro_text
            + "\n\n".join(detail_sections)
            + multi_tx_note
            + "\n---\n**Langkah Selanjutnya (Cek Nilai Taksiran Resmi):**\n"
            "Untuk melihat perkiraan harga taksiran dan dana pinjaman resmi sesuai daftar harga koperasi, silakan buka menu **Cek Barang** di aplikasi lalu pilih kategori dan tipe barang di atas.\n\n"
            "Jika ingin memastikan kelengkapan syarat atau menanyakan kecocokan barang lebih lanjut, Anda juga bisa salin dan isi format singkat berikut di chat:\n"
            "```text\n"
            f"{followup_template_str}\n"
            "```"
        )

        detected_names = ", ".join(it["item_name"] for it in valid_items)
        user_log = f"[Mengirim {len(images)} Foto Barang: {detected_names}] {user_note}".strip()
        self._record_turn(user_id, user_log, reply_text)

        return {
            "intent": "jenis_barang",
            "source": f"vision_{model_used}",
            "items": items_output,
            "followup_template": followup_template_str,
            "reply": reply_text,
        }

    def reply(
        self,
        user_message: str,
        user_id: str,
        transaction_context: str | None = None,
        rates_override: dict | None = None,
    ) -> dict:
        if not user_id or not str(user_id).strip():
            raise ValueError("user_id wajib diisi dan tidak boleh kosong.")

        if not user_message or not user_message.strip():
            return {
                "intent": "invalid_input",
                "source": "validation",
                "reply": "Halo! Ada yang bisa saya bantu seputar layanan gadai di KSP Cempaka Charta Sejahtera?",
            }

        user_id = str(user_id).strip()
        history_text = self._format_history(user_id)
        cleaned = clean_text(user_message)
        has_tx_ctx = bool(transaction_context and str(transaction_context).strip())

        intent = self.classify_intent(
            user_message,
            user_id=user_id,
            has_transaction_context=has_tx_ctx,
        )

        if intent == "di_luar_konteks":
            guardrail_prompt = f"""Kamu adalah staf Customer Service KSP Cempaka Charta Sejahtera (koperasi gadai barang) yang hangat, ramah untuk orang awam, dan tidak kaku seperti robot.

RIWAYAT PERCAKAPAN:
{history_text}

PESAN USER TERBARU: "{user_message}"

INSTRUKSI:
- Jika user hanya menyapa ringan ("halo", "pagi", "makasih", "oke paham"), balas dengan hangat dan tawarkan bantuan dengan bahasa sehari-hari.
- Jika user bertanya topik di luar layanan gadai/koperasi, tolak dengan sopan, santai, dan tidak menggurui (maksimal 2 kalimat), lalu arahkan kembali ke bantuan gadai barang, cek syarat, atau simulasi bunga."""

            llm_text, model_used = self._call_gemini(guardrail_prompt)
            if llm_text:
                self._record_turn(user_id, user_message, llm_text)
                return {
                    "intent": intent,
                    "source": f"guardrail_{model_used}",
                    "reply": llm_text,
                }

            fallback_guardrail = (
                "Waduh, kalau soal itu di luar bidang saya nih. Saya khusus membantu informasi seputar "
                "gadai barang, hitungan bunga, dan cara menebus barang di KSP Cempaka Charta Sejahtera. "
                "Ada barang yang rencana mau digadaikan atau ditanyakan?"
            )
            self._record_turn(user_id, user_message, fallback_guardrail)
            return {"intent": intent, "source": "guardrail_fallback", "reply": fallback_guardrail}

        if intent == "keluhan":
            complaint_prompt = f"""Kamu adalah staf Customer Service KSP Cempaka Charta Sejahtera yang empatik, menenangkan, dan ramah.

RIWAYAT PERCAKAPAN:
{history_text}

KELUHAN NASABAH: "{user_message}"

ATURAN WAJIB:
- Sampaikan permohonan maaf dengan tulus atas kendala yang dialami anggota.
- Tawarkan bantuan untuk meneruskan keluhan ini ke Pengurus KSP Cempaka agar segera ditindaklanjuti secara manual (arahkan anggota untuk menekan tombol **"Teruskan ke Pengurus"** yang tersedia pada layar jika ingin keluhan ini dikirimkan).
- DILARANG meminta nomor WhatsApp, nomor telepon, NIK, atau data pribadi apa pun karena data kontak anggota sudah tercatat di sistem.
- JANGAN mengklaim bahwa keluhan sudah diteruskan atau sudah dicatat sebelum anggota menekan tombol eskalasi.
- Maksimal 3 kalimat, singkat dan menenangkan."""

            llm_text, model_used = self._call_gemini(complaint_prompt)
            reply_text = llm_text or (
                "Mohon maaf atas kendala yang Anda alami ya. Jika berkenan, keluhan ini bisa langsung kami teruskan "
                "ke Pengurus KSP Cempaka Charta Sejahtera untuk dicek lebih lanjut—silakan tekan tombol "
                "**\"Teruskan ke Pengurus\"** di bawah pesan ini agar tim pengurus segera menindaklanjutinya."
            )
            self._record_turn(user_id, user_message, reply_text)
            return {
                "intent": intent,
                "source": f"complaint_offer_{model_used}" if llm_text else "complaint_offer_fallback",
                "reply": reply_text,
            }

        if intent == "status_transaksi":
            if has_tx_ctx:
                tx_prompt = f"""Kamu adalah CS KSP Cempaka Charta Sejahtera. Jelaskan status transaksi nasabah di bawah ini dengan bahasa sehari-hari yang ramah dan jelas.
DATA TRANSAKSI NASABAH:
{transaction_context}

PERTANYAAN NASABAH: {user_message}"""
                llm_text, model_used = self._call_gemini(tx_prompt)
                if llm_text:
                    self._record_turn(user_id, user_message, llm_text)
                    return {
                        "intent": intent,
                        "source": f"transaction_db_{model_used}",
                        "reply": llm_text,
                    }

            reply_text = (
                "Untuk melihat status transaksi gadai, rincian bunga berjalan, atau tanggal jatuh tempo terbaru, "
                "Anda bisa langsung buka menu **Gadai Saya** di aplikasi KSP Cempaka Charta Sejahtera. "
                "Kalau ada kendala pada nomor kontrak tertentu, boleh tuliskan nomor kontraknya di sini ya supaya saya bantu arahkan."
            )
            self._record_turn(user_id, user_message, reply_text)
            return {
                "intent": intent,
                "source": "transaction_hook",
                "reply": reply_text,
            }

        hist = self._get_history(user_id)
        is_post_image_detail = bool(
            hist
            and "[Mengirim" in hist[-2]["text"]
            and re.search(r"\b(?:merek|merk|tipe|ram|rom|kelengkapan|kondisi|kapasitas|liter|normal|minus|dus|charger)\b", cleaned)
        )

        search_query = user_message
        if len(cleaned.split()) <= 7 and hist:
            search_query = f"{hist[-2]['text']} {user_message}"

        context = self.retrieve_context(search_query, top_k=4)
        math_note = "" if is_post_image_detail else self._compute_pawn_math(
            user_message,
            history_text,
            rates_override=rates_override,
        )

        post_image_instruction = ""
        if is_post_image_detail:
            post_image_instruction = """
KHUSUS LANJUTAN DETAIL FOTO BARANG:
Anggota baru saja melengkapi detail spesifikasi/kondisi barang yang fotonya dikirim sebelumnya.
Aturan wajib:
1. JANGAN menebak atau menyebutkan nominal harga taksiran maupun nominal rupiah pinjaman secara mandiri.
2. Konfirmasi kelayakan jenis barang tersebut sebagai jaminan di KSP Cempaka berdasarkan referensi resmi (termasuk catatan dokumen kepemilikan seperti nota/kuitansi/BPKB atau kondisi fisik jika ada minus).
3. Arahkan anggota untuk membuka menu **Cek Barang** di aplikasi dan memasukkan detail merek/tipe tersebut agar sistem menampilkan taksiran harga resmi dan plafon pinjaman sesuai daftar harga koperasi."""

        rag_prompt = f"""Kamu adalah staf Customer Service resmi KSP Cempaka Charta Sejahtera yang sangat ramah, sabar, dan pandai menjelaskan aturan gadai kepada **orang awam** dengan bahasa sehari-hari yang sederhana.

ATURAN KETAT (WAJIB DIPATUHI):
1. Jawab HANYA berdasarkan fakta pada REFERENSI RESMI dan HASIL KALKULATOR PASTI di bawah.
2. JANGAN PERNAH MENGARANG aturan, harga pasar, atau pengecualian yang tidak tertulis di referensi.
3. Jelaskan istilah koperasi dengan bahasa sederhana agar orang awam langsung paham ("nilai taksiran" = perkiraan harga barang setelah dicek pengurus; "pokok pinjaman" = uang tunai yang diterima nasabah).
4. Jika ada HASIL KALKULATOR PASTI di bawah, **WAJIB cantumkan semua angka simulasi tepat dari hasil kalkulator** (baik Skenario Pokok Pinjaman maupun Skenario Nilai Taksiran beserta bunga per bulan dan total tebusannya).
5. Jangan pernah menampilkan kode internal dokumen seperti "[K-11]" atau "faq_cadangan.csv".
6. Akhiri dengan 1 tawaran bantuan lanjutan yang relevan.
{post_image_instruction}

---
RIWAYAT PERCAKAPAN SEBELUMNYA:
{history_text}

INTENT TERDETEKSI: {intent}
{math_note}

REFERENSI RESMI KSP CEMPAKA CHARTA SEJAHTERA:
{context}

PERTANYAAN NASABAH TERBARU: {user_message}
JAWABAN CS KSP CEMPAKA:"""

        llm_text, model_used = self._call_gemini(rag_prompt)
        if llm_text:
            self._record_turn(user_id, user_message, llm_text)
            return {
                "intent": intent,
                "source": f"rag_{model_used} ({self.embedding_mode})",
                "reply": llm_text,
            }

        fallback_reply = self._synthesize_natural_fallback(context, math_note)
        self._record_turn(user_id, user_message, fallback_reply)
        return {
            "intent": intent,
            "source": f"natural_fallback ({model_used})",
            "reply": fallback_reply,
        }