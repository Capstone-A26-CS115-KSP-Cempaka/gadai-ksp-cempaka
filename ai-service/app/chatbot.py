import hashlib
import json
import os
import re
import time
from collections import OrderedDict
from pathlib import Path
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

# Konfigurasi default tarif gadai (bisa di-override dinamis via env atau endpoint API)
DEFAULT_RATES_CONFIG = {
    "emas": {"pct": 0.85, "label": "Perhiasan Emas"},
    "elektronik_gadget": {"pct": 0.80, "label": "Laptop / Smartphone / Motor"},
    "sepeda": {"pct": 0.75, "label": "Sepeda"},
    "elektronik_rumah_tangga": {"pct": 0.70, "label": "Elektronik Rumah Tangga"},
    "umum": {"pct": 0.80, "label": "Standar / Kategori Umum"},
    "monthly_interest_rate": float(os.getenv("PAWN_MONTHLY_RATE", "0.02")),
}


def clean_text(text: str) -> str:
    text = str(text).lower().strip()
    text = re.sub(r"[^a-z0-9\s\?\-]", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def format_rupiah(amount: float | int) -> str:
    return f"Rp{int(round(amount)):,}".replace(",", ".")


class SingleCollateralItem(BaseModel):
    category_key: str = Field(
        description=(
            "Pilih TEPAT SATU dari: 'emas', 'elektronik_gadget', 'sepeda', 'elektronik_rumah_tangga', "
            "atau 'bukan_barang_gadai'."
        )
    )
    item_name: str = Field(
        description=(
            "Nama umum barang dan merek (jika logo/tulisan merek terlihat jelas). "
            "Jangan mengarang tipe/seri spesifik jika tidak terlihat jelas di foto."
        )
    )
    visual_condition: str = Field(
        description=(
            "1 kalimat singkat dan natural mengenai kondisi fisik utama yang relevan untuk penilaian gadai "
            "(misal: 'Bodi tampak utuh dan bersih' atau 'Tampak bagian belakang dengan casing terpasang'). "
            "Hindari detail remeh seperti motif stiker atau aksesori tidak relevan."
        )
    )
    market_price_min: int = Field(
        description="Perkiraan batas bawah harga pasar bekas wajar di Indonesia dalam Rupiah (bilangan bulat)."
    )
    market_price_max: int = Field(
        description="Perkiraan batas atas harga pasar bekas wajar di Indonesia dalam Rupiah (bilangan bulat)."
    )
    follow_up_fields: list[str] = Field(
        description=(
            "3 sampai 4 poin isian singkat spesifik untuk jenis barang ini yang perlu dilengkapi nasabah agar taksiran akurat "
            "(contoh untuk HP/Laptop: ['Merek & Tipe lengkap', 'Kapasitas RAM / Memori', 'Kondisi layar & fungsi (normal/minus)', 'Kelengkapan (dus, charger, nota)']; "
            "contoh untuk Rice Cooker/Elektronik: ['Merek & Kapasitas (liter/ukuran)', 'Fungsi pemanas/mesin (normal/minus)', 'Kelengkapan (panci dalam, kabel, dus)'])."
        )
    )


class MultiVisualAppraisalSchema(BaseModel):
    items: list[SingleCollateralItem] = Field(
        description="Daftar semua barang fisik yang terlihat di seluruh foto yang dikirimkan (pisahkan setiap barang menjadi elemen tersendiri)."
    )
    rejection_reason: str = Field(
        description="Jika tidak ada satu pun barang yang valid digadaikan, jelaskan singkat isi fotonya. Jika ada barang valid, isi string kosong."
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

    def get_rates(self) -> dict:
        """Mengembalikan konfigurasi tarif taksiran & suku bunga aktif saat ini."""
        return {
            "categories": {
                k: dict(v) for k, v in self.rates.items() if k != "monthly_interest_rate"
            },
            "monthly_interest_rate": self.rates["monthly_interest_rate"],
        }

    def update_rates(
        self,
        monthly_interest_rate: float | None = None,
        category_percentages: dict[str, float] | None = None,
    ) -> dict:
        """Memperbarui suku bunga bulanan dan/atau persentase plafon kategori secara dinamis."""
        if monthly_interest_rate is not None:
            if not (0.001 <= monthly_interest_rate <= 0.20):
                raise ValueError("monthly_interest_rate harus berada di antara 0.001 (0.1%) hingga 0.20 (20%).")
            self.rates["monthly_interest_rate"] = round(float(monthly_interest_rate), 6)

        if category_percentages:
            valid_keys = {"emas", "elektronik_gadget", "sepeda", "elektronik_rumah_tangga", "umum"}
            for key, pct_val in category_percentages.items():
                if key not in valid_keys:
                    raise ValueError(f"Kategori '{key}' tidak dikenali. Pilih dari: {', '.join(sorted(valid_keys))}.")
                if not (0.10 <= pct_val <= 1.00):
                    raise ValueError(f"Persentase untuk '{key}' harus di antara 0.10 (10%) hingga 1.00 (100%).")
                self.rates[key]["pct"] = round(float(pct_val), 4)

        return self.get_rates()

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

        # Jika user membalas isian detail barang setelah kirim foto, arahkan ke ketentuan_gadai (simulasi taksiran)
        is_detail_followup = bool(
            re.search(r"\b(?:merek|merk|tipe|ram|rom|kelengkapan|kondisi|kapasitas|liter|normal|minus|dus|charger)\b", cleaned)
        )
        if user_id:
            hist = self._get_history(user_id)
            if hist and "[Mengirim" in hist[-2]["text"] and is_detail_followup:
                return "ketentuan_gadai"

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

    def _match_item_category(self, text: str) -> tuple[float, str] | None:
        t = text.lower()
        if re.search(r"\b(?:perhiasan\s+)?emas\b|\bkalung\b|\bcincin\b|\bgelang\b|\bliontin\b|\banting\b", t):
            cfg = self.rates["emas"]
            return cfg["pct"], cfg["label"]
        if re.search(r"\bsepeda\b", t) and "motor" not in t:
            cfg = self.rates["sepeda"]
            return cfg["pct"], cfg["label"]
        if re.search(r"\btv\b|\bkulkas\b|\bkompor\b|\bkipas\b|\bac\b|\brice cooker\b|\bdispenser\b", t):
            cfg = self.rates["elektronik_rumah_tangga"]
            return cfg["pct"], cfg["label"]
        if re.search(r"\blaptop\b|\bhp\b|\bhandphone\b|\bsmartphone\b|\bmotor\b|\bsepeda motor\b", t):
            cfg = self.rates["elektronik_gadget"]
            return cfg["pct"], cfg["label"]
        return None

    def _detect_item_pct(self, user_message: str, history_text: str, use_history: bool) -> tuple[float, str]:
        current_match = self._match_item_category(user_message)
        if current_match:
            return current_match

        if use_history and history_text != "(Belum ada percakapan sebelumnya)":
            hist_match = self._match_item_category(history_text)
            if hist_match:
                return hist_match

        cfg = self.rates["umum"]
        return cfg["pct"], cfg["label"]

    def _compute_pawn_math(self, user_message: str, history_text: str) -> str:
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

        m_bulan = re.search(r"bulan\s*(?:ke[-\s]*)?(\d+)|(\d+)\s*bulan", msg_low)
        bulan = int(m_bulan.group(1) or m_bulan.group(2)) if m_bulan else 1
        pct, item_label = self._detect_item_pct(user_message, history_text, use_history=from_history)
        pct_int = int(round(pct * 100))
        monthly_rate = self.rates["monthly_interest_rate"]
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
            lines.append(f"  * Pinjaman maksimal ({pct_int}% dari taksiran): {format_rupiah(max_loan)} | Pinjaman minimal: {format_rupiah(min_loan)}")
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
                        time.sleep(1.2)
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

    def estimate_from_images(
        self,
        images: list[tuple[bytes, str]],
        user_id: str,
        user_message: str = "",
    ) -> dict:
        """Menganalisis 1 atau beberapa foto barang & menyediakan template isian lanjutan untuk nasabah."""
        if not user_id or not str(user_id).strip():
            raise ValueError("user_id wajib diisi dan tidak boleh kosong.")

        user_id = str(user_id).strip()
        user_note = user_message.strip()

        if not self.gemini_client:
            return {
                "intent": "estimasi_gambar",
                "source": "vision_unavailable",
                "appraisals": [],
                "followup_template": "",
                "reply": (
                    "Maaf, fitur analisis foto sedang tidak tersedia karena layanan AI belum terhubung. "
                    "Anda bisa menuliskan nama barang dan perkiraan harganya di kolom chat supaya saya hitungkan simulasinya ya!"
                ),
            }

        vision_prompt = f"""Kamu adalah asisten penaksir awal untuk KSP Cempaka Charta Sejahtera yang ramah, teliti, dan natural.
Nasabah mengirimkan {len(images)} foto barang. Identifikasi SEMUA barang fisik yang terlihat secara terpisah per barang.

Catatan tambahan dari nasabah: "{user_note if user_note else 'Tidak ada catatan tambahan'}"

ATURAN IDENTIFIKASI VISUAL (WAJIB DIPATUHI):
1. Amati bentuk keseluruhan, proporsi, tutup, tombol, layar, dan fungsi alat dengan teliti sebelum menamai barang:
   - Tabung/oval dengan tutup berengsel di atas dan tombol Cook/Warm adalah **Rice Cooker / Magic Com** (BUKAN dispenser air).
   - Galon atau kotak tinggi dengan keran air adalah **Dispenser Air**.
   - Jangan menebak merek atau seri spesifik jika logo/tulisannya tidak terbaca jelas di foto; cukup tulis jenis barangnya secara akurat (misal: "Rice Cooker", "Smartphone Android", "Laptop").
2. Pada `visual_condition`, tulis 1 kalimat yang natural, singkat, dan fokus pada kondisi fisik yang berpengaruh ke harga gadai (seperti bodi, layar, kebersihan). JANGAN menyebutkan motif stiker, warna casing lucu, atau aksesori kecil yang tidak memengaruhi nilai gadai.
3. Pilih `category_key`:
   - 'emas': perhiasan emas atau logam mulia.
   - 'elektronik_gadget': laptop, HP/smartphone, tablet, kamera, monitor, atau sepeda motor.
   - 'sepeda': sepeda kayuh / lipat / MTB.
   - 'elektronik_rumah_tangga': rice cooker, TV, kulkas, AC, dispenser, kipas angin, kompor.
   - 'bukan_barang_gadai': HANYA jika foto berupa selfie wajah, meme, tangkapan layar teks, atau objek non-gadai."""

        contents_payload = [
            types.Part.from_bytes(data=img_bytes, mime_type=mime_type)
            for img_bytes, mime_type in images
        ]
        contents_payload.append(vision_prompt)

        # Prioritaskan gemini-3.8-flash agar pengenalan objek rumah tangga & gadget lebih akurat
        candidate_models = [
            "gemini-3.8-flash",
            "gemini-3.5-flash-lite",
            "gemini-3.1-flash-lite",
        ]

        parsed_data = None
        model_used = ""
        last_err = ""

        for model_name in candidate_models:
            for attempt in range(2):
                try:
                    response = self.gemini_client.models.generate_content(
                        model=model_name,
                        contents=contents_payload,
                        config=types.GenerateContentConfig(
                            response_mime_type="application/json",
                            response_schema=MultiVisualAppraisalSchema,
                            temperature=0.0,
                        ),
                    )
                    if response.text:
                        parsed_data = json.loads(response.text)
                        model_used = model_name
                        break
                except Exception as e:
                    err_str = str(e)
                    last_err = f"{model_name}: {type(e).__name__}"
                    if "503" in err_str and attempt == 0:
                        time.sleep(1.2)
                        continue
                    break
            if parsed_data:
                break

        if not parsed_data:
            return {
                "intent": "estimasi_gambar",
                "source": f"vision_error ({last_err})",
                "appraisals": [],
                "followup_template": "",
                "reply": (
                    "Maaf, sistem mengalami kendala saat memproses foto tersebut. "
                    "Silakan unggah ulang foto dengan ukuran lebih ringan atau tuliskan nama serta perkiraan harga barangnya di sini ya."
                ),
            }

        raw_items = parsed_data.get("items", [])
        valid_items = [
            it for it in raw_items
            if it.get("category_key") and it.get("category_key") != "bukan_barang_gadai"
        ]

        if not valid_items:
            alasan = parsed_data.get("rejection_reason", "").strip()
            detail_alasan = f" ({alasan})" if alasan else ""
            reply_invalid = (
                f"Maaf, foto yang dikirim belum dapat diproses sebagai jaminan gadai{detail_alasan}. "
                "Pastikan foto menampilkan fisik barang seperti laptop, HP, kendaraan, atau perhiasan emas dengan jelas ya."
            )
            self._record_turn(user_id, f"[Mengirim {len(images)} Foto] {user_note}".strip(), reply_invalid)
            return {
                "intent": "estimasi_gambar",
                "source": f"vision_rejected_{model_used}",
                "appraisals": [],
                "followup_template": "",
                "reply": reply_invalid,
            }

        monthly_rate = self.rates["monthly_interest_rate"]
        rate_pct_str = f"{monthly_rate * 100:g}%"

        appraisals_output = []
        detail_sections = []
        template_blocks = []

        total_price_min = 0
        total_price_max = 0
        total_loan_min = 0.0
        total_loan_max = 0.0
        total_interest_max = 0.0

        for idx, item in enumerate(valid_items, 1):
            cat_key = item.get("category_key", "umum")
            cat_cfg = self.rates.get(cat_key, self.rates["umum"])
            pct = cat_cfg["pct"]
            pct_int = int(round(pct * 100))

            p_min = max(0, int(item.get("market_price_min", 0)))
            p_max = max(p_min, int(item.get("market_price_max", p_min)))
            l_min = p_min * pct
            l_max = p_max * pct
            bunga_max = l_max * monthly_rate

            total_price_min += p_min
            total_price_max += p_max
            total_loan_min += l_min
            total_loan_max += l_max
            total_interest_max += bunga_max

            fields_list = item.get("follow_up_fields") or [
                "Merek & Tipe lengkap",
                "Spesifikasi utama / Kapasitas",
                "Kondisi fungsi (normal / ada minus)",
                "Kelengkapan (dus, charger/kabel, nota)",
            ]

            appraisals_output.append({
                "item_number": idx,
                "item_name": item["item_name"],
                "category_key": cat_key,
                "category_label": cat_cfg["label"],
                "visual_condition": item["visual_condition"],
                "market_price_min": p_min,
                "market_price_max": p_max,
                "loan_percentage": pct,
                "loan_min": round(l_min),
                "loan_max": round(l_max),
                "monthly_interest_max": round(bunga_max),
                "follow_up_fields": fields_list,
            })

            prefix_judul = f"### Barang {idx}: {item['item_name']}" if len(valid_items) > 1 else f"### Hasil Pengecekan Awal: {item['item_name']}"
            detail_sections.append(
                f"{prefix_judul}\n"
                f"- **Kategori & Plafon Maksimal:** {cat_cfg['label']} ({pct_int}%)\n"
                f"- **Kondisi Terlihat:** {item['visual_condition']}\n"
                f"- **Perkiraan Nilai Taksiran:** {format_rupiah(p_min)} – {format_rupiah(p_max)}\n"
                f"- **Estimasi Dana Pinjaman Cair:** **{format_rupiah(l_min)} – {format_rupiah(l_max)}**\n"
                f"- **Estimasi Bunga ({rate_pct_str}/bulan):** {format_rupiah(bunga_max)}/bulan (untuk plafon maksimal)"
            )

            header_tpl = f"[Barang {idx}: {item['item_name']}]" if len(valid_items) > 1 else f"[Detail {item['item_name']}]"
            field_lines = "\n".join(f"- {fld}: " for fld in fields_list)
            template_blocks.append(f"{header_tpl}\n{field_lines}")

        multi_note = ""
        if len(valid_items) > 1:
            multi_note = (
                f"\n---\n**Total Gabungan ({len(valid_items)} Barang — dibuat {len(valid_items)} transaksi terpisah):**\n"
                f"- **Total Nilai Taksiran:** {format_rupiah(total_price_min)} – {format_rupiah(total_price_max)}\n"
                f"- **Total Estimasi Pinjaman Cair:** **{format_rupiah(total_loan_min)} – {format_rupiah(total_loan_max)}**\n"
                f"- **Total Estimasi Bunga ({rate_pct_str}/bulan):** {format_rupiah(total_interest_max)}/bulan\n"
            )

        followup_template_str = "\n\n".join(template_blocks)
        followup_instruction_block = (
            "\n---\n**Lengkapi Detail Barang untuk Analisis Lebih Akurat:**\n"
            "Karena foto hanya menampilkan tampilan luar, silakan salin dan isi format singkat di bawah ini lalu kirim balik di chat ya supaya saya hitungkan estimasi yang lebih presisi:\n"
            "```text\n"
            f"{followup_template_str}\n"
            "```"
        )

        history_nominal_hint = f"{int(round(total_price_max / 1000))} ribu" if total_price_max >= 50_000 else ""
        detected_names = ", ".join(it["item_name"] for it in valid_items)
        user_log = f"[Mengirim {len(images)} Foto Barang: {detected_names}] {user_note}".strip()

        header_intro = (
            f"Halo! Saya mendeteksi **{len(valid_items)} barang** dari foto yang Anda kirimkan (acuan awal {history_nominal_hint}):\n\n"
            if len(valid_items) > 1
            else f"Halo! Berikut hasil pengecekan awal dari foto barang yang Anda kirimkan (acuan awal {history_nominal_hint}):\n\n"
        )

        reply_text = (
            header_intro
            + "\n\n".join(detail_sections)
            + multi_note
            + followup_instruction_block
            + "\n\n*Catatan: 1 transaksi gadai berlaku untuk 1 barang. Angka di atas merupakan simulasi awal berdasarkan foto; "
            "nilai taksiran dan pencairan final ditentukan setelah pemeriksaan fisik serta kelengkapan dokumen (KTP asli/surat terkait) oleh pengurus KSP Cempaka Charta Sejahtera.*"
        )

        self._record_turn(user_id, user_log, reply_text)

        return {
            "intent": "estimasi_gambar",
            "source": f"vision_{model_used}",
            "appraisals": appraisals_output,
            "followup_template": followup_template_str,
            "reply": reply_text,
        }

    def reply(
        self,
        user_message: str,
        user_id: str,
        transaction_context: str | None = None,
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

        # Cek apakah user sedang membalas dengan isian detail barang setelah mengirim foto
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
        math_note = "" if is_post_image_detail else self._compute_pawn_math(user_message, history_text)

        post_image_instruction = ""
        if is_post_image_detail:
            monthly_rate_pct = f"{self.rates['monthly_interest_rate'] * 100:g}%"
            post_image_instruction = f"""
KHUSUS LANJUTAN ANALISIS FOTO BARANG:
Nasabah baru saja melengkapi detail spesifikasi/kondisi barang yang fotonya dikirim sebelumnya!
Tugasmu sekarang:
1. Perbarui perkiraan **Nilai Taksiran Pasar Bekas** di Indonesia berdasarkan merek, tipe, kapasitas, kondisi, dan kelengkapan yang baru saja disebutkan nasabah (jika merek/tipe-nya tergolong seri tertentu, sesuaikan rentang harga wajarnya secara realistis; jika ada minus, sesuaikan turun; jika lengkap dus/charger & mulus, sesuaikan naik).
2. Hitung ulang **Estimasi Dana Pinjaman Cair** berdasarkan persentase kategori resmi:
   - Perhiasan Emas: {int(round(self.rates['emas']['pct']*100))}%
   - Laptop / Smartphone / Motor: {int(round(self.rates['elektronik_gadget']['pct']*100))}%
   - Sepeda: {int(round(self.rates['sepeda']['pct']*100))}%
   - Elektronik Rumah Tangga (Rice Cooker, TV, Kulkas, dll): {int(round(self.rates['elektronik_rumah_tangga']['pct']*100))}%
3. Hitung ulang **Estimasi Bunga ({monthly_rate_pct}/bulan)** dari plafon pinjaman tersebut.
4. Sajikan dalam poin ringkas yang rapi, natural, dan langsung membantu nasabah memutuskan apakah ingin lanjut mengajukan ke kantor KSP Cempaka."""

        rag_prompt = f"""Kamu adalah staf Customer Service resmi KSP Cempaka Charta Sejahtera yang sangat ramah, sabar, dan pandai menjelaskan aturan gadai kepada **orang awam** dengan bahasa sehari-hari yang sederhana.

ATURAN KETAT (WAJIB DIPATUHI):
1. Jawab HANYA berdasarkan fakta pada REFERENSI RESMI dan HASIL KALKULATOR PASTI di bawah.
2. JANGAN PERNAH MENGARANG aturan atau pengecualian yang tidak tertulis di referensi! Contoh: jika referensi hanya menyebut "KTP asli" dan tidak menyebut soal resi KTP, SIM, atau Kartu Keluarga, katakan dengan jujur bahwa syarat wajibnya adalah **KTP asli** dan arahkan nasabah konfirmasi ke pengurus kantor jika KTP fisiknya belum jadi.
3. Jelaskan istilah koperasi dengan bahasa sederhana agar orang awam langsung paham ("nilai taksiran" = perkiraan harga barang setelah dicek pengurus; "pokok pinjaman" = uang tunai yang diterima nasabah).
4. Jika ada HASIL KALKULATOR PASTI di bawah, **WAJIB cantumkan semua angka simulasi tepat dari hasil kalkulator** (baik Skenario Pokok Pinjaman maupun Skenario Nilai Taksiran beserta bunga per bulan dan total tebusannya) agar nasabah mendapat rincian lengkap.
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


if __name__ == "__main__":
    bot = KSPAssistant()
    print(f"=== CS VIRTUAL KSP CEMPAKA V2.9 AKTIF [Vector: {bot.embedding_mode}] ===")
    print("Ketik 'exit' untuk berhenti.\n")
    while True:
        msg = input("Nasabah: ")
        if msg.lower().strip() == "exit":
            break
        if not msg.strip():
            continue
        res = bot.reply(msg, user_id="cli_tester")
        print(f"-> [Intent: {res['intent']} | Source: {res['source']}]")
        print(f"CS KSP: {res['reply']}\n")