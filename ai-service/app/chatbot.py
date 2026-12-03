import hashlib
import os
import re
import time
from collections import defaultdict
from pathlib import Path
import numpy as np
import joblib
import pandas as pd
import faiss
from dotenv import load_dotenv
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
# Ditambahkan ke prompt bila anggota melampirkan foto (dikirim backend, tidak disimpan).
CATATAN_FOTO = (
    "\n\nCATATAN: Anggota melampirkan foto (maks 2) bersama pertanyaannya. Gunakan foto hanya untuk "
    "memahami pertanyaan (mis. jenis atau kondisi barang). JANGAN menyebut taksiran atau harga pasti "
    "dari foto; nilai taksiran resmi ditentukan pengurus saat barang dicek di kantor. Jangan membaca "
    "atau mengulang data pribadi (nama, NIK, alamat) yang terlihat di foto."
)


def clean_text(text: str) -> str:
    text = str(text).lower().strip()
    text = re.sub(r"[^a-z0-9\s\?\-]", " ", text)
    text = re.sub(r"\s+", " ", text).strip()
    return text


def format_rupiah(amount: float | int) -> str:
    return f"Rp{int(round(amount)):,}".replace(",", ".")


class KSPAssistant:
    def __init__(self):
        self.intent_model = joblib.load(MODEL_PATH)
        api_key = os.getenv("GEMINI_API_KEY", "").strip()
        self.gemini_client = (
            genai.Client(api_key=api_key) if (HAS_GENAI and api_key) else None
        )
        self.embedding_mode = "none"
        self.chat_histories: dict[str, list[dict]] = defaultdict(list)

        self.knowledge_chunks = self._load_knowledge_base()
        self.faiss_index = None
        self.fallback_vectorizer = None
        self._build_vector_store()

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
        """Klasifikasi intent dengan aturan pengaman keluhan, transaksi pribadi, dan simulasi."""
        cleaned = clean_text(user_message)
        intent = self.intent_model.predict([cleaned])[0]

        # 1. Deteksi kalimat pengandaian/hipotetis HANYA dari kata pengandaian (bukan dari '?')
        is_hypothetical_question = bool(
            re.search(
                r"\b(?:kalau|kalo|jika|misal|misalnya|seandainya|apa\s+yang\s+terjadi)\b",
                cleaned,
            )
        )

        # Aturan pengaman keluhan eksplisit (selalu keluhan)
        explicit_complaint_patterns = [
            r"\b(?:udah|sudah)\s+(?:transfer|tf|bayar|lunas).*(?:belum\s+berubah|masih\s+belum|belum\s+masuk|belum\s+tercatat|nyangkut|pending)\b",
            r"\b(?:sudah|udah)\s+bayar.*(?:masih\s+dibilang\s+nunggak|belum\s+lunas)\b",
            r"\bstatus\s+(?:masih\s+)?belum\s+berubah\b",
            r"\b(?:komplain|keluhan|kecewa|salah\s+hitung|tagihan\s+salah|bunga\s+salah|bukti\s+transfer.*ditolak|lama\s+banget\s+balas)\b",
        ]
        if any(re.search(pat, cleaned) for pat in explicit_complaint_patterns):
            return "keluhan"

        # Kata ambigu (error, gagal bayar, tidak sesuai) -> keluhan jika BUKAN kalimat pengandaian
        ambiguous_complaint_pattern = r"\b(?:error|gagal\s+bayar|tidak\s+sesuai)\b"
        if not is_hypothetical_question and re.search(ambiguous_complaint_pattern, cleaned):
            return "keluhan"

        # Cegah model ML memprediksi 'keluhan' HANYA jika ada kata pengandaian eksplisit
        if intent == "keluhan" and is_hypothetical_question:
            intent = "cara_tebus" if any(k in cleaned for k in ["nebus", "tebus"]) else "ketentuan_gadai"

        # Cegah 'cara_tebus' terpicu pada pertanyaan kendala umum tanpa kata tebus/pelunasan
        if intent == "cara_tebus" and not any(k in cleaned for k in ["nebus", "tebus", "pelunasan", "lunas"]):
            intent = "ketentuan_gadai"

        # 2. Deteksi pertanyaan tebus/tagihan milik pribadi -> arahkan ke status_transaksi
        is_personal_query = bool(re.search(r"\b(?:saya|aku|punyaku|milik\s+saya)\b", cleaned))
        is_tebus_or_bill = any(k in cleaned for k in ["nebus", "tebus", "biaya tebus", "tagihan", "pelunasan"])

        if is_personal_query and is_tebus_or_bill and has_transaction_context:
            return "status_transaksi"

        # 3. Aturan simulasi / aturan umum (hanya jika BUKAN pertanyaan transaksi pribadi)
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

        # 4. Follow-up pendek
        if (
            user_id
            and len(cleaned.split()) <= 6
            and self.chat_histories[user_id]
            and intent == "di_luar_konteks"
        ):
            prev_user = self.chat_histories[user_id][-2]["text"]
            intent = self.intent_model.predict([clean_text(f"{prev_user} {user_message}")])[0]

        return intent

    def _extract_nominals(self, text: str) -> list[float]:
        """Mengekstrak semua nominal rupiah (jutaan/ribuan) yang disebut user."""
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

    # TODO: Persentase taksiran barang (85/80/75/70) dan suku bunga 2% masih hardcoded sebagai fallback.
    # Ke depannya backend akan mengirimkan konfigurasi persentase & bunga dinamis melalui transaction_context.
    def _match_item_category(self, text: str) -> tuple[float, str] | None:
        """Mencocokkan kategori barang secara eksplisit pada teks tertentu."""
        t = text.lower()
        if re.search(r"\b(?:perhiasan\s+)?emas\b|\bkalung\b|\bcincin\b|\bgelang\b|\bliontin\b|\banting\b", t):
            return 0.85, "Perhiasan Emas"
        if re.search(r"\bsepeda\b", t) and "motor" not in t:
            return 0.75, "Sepeda"
        if re.search(r"\btv\b|\bkulkas\b|\bkompor\b|\bkipas\b|\bac\b|\brice cooker\b", t):
            return 0.70, "Elektronik Rumah Tangga"
        if re.search(r"\blaptop\b|\bhp\b|\bhandphone\b|\bsmartphone\b|\bmotor\b|\bsepeda motor\b", t):
            return 0.80, "Laptop / Smartphone / Motor"
        return None

    def _detect_item_pct(self, user_message: str, history_text: str, use_history: bool) -> tuple[float, str]:
        """
        Cek kategori barang di pesan terbaru terlebih dahulu.
        Hanya fallback ke riwayat jika user menanyakan lanjutan tanpa nominal baru (use_history=True).
        """
        current_match = self._match_item_category(user_message)
        if current_match:
            return current_match

        if use_history and history_text != "(Belum ada percakapan sebelumnya)":
            hist_match = self._match_item_category(history_text)
            if hist_match:
                return hist_match

        return 0.80, "Standar / Kategori Umum"

    def _compute_pawn_math(self, user_message: str, history_text: str) -> str:
        """Kalkulator deterministik multi-nominal & multi-bulan (0% salah hitung)."""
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

        # TODO: Suku bunga 0.02 (2%/bulan) di bawah ini masih default statis; sinkronkan dengan nilai dari backend jika tersedia.
        monthly_rate = 0.02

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
                lines.append(f"  * Barang {idx} (taksiran {format_rupiah(n)}): pinjaman maks ({pct_int}%) = {format_rupiah(mx)}, bunga 2%/bln = {format_rupiah(mx * monthly_rate)}/bulan.")
            lines.append(f"  * Gabungan seluruh barang (pinjaman maksimal {pct_int}%): total pinjaman {format_rupiah(total_max_loan)}, total bunga = {format_rupiah(total_bunga_max)}/bulan.")
            lines.append(f"- Jika nominal tersebut adalah **Pokok Pinjaman yang disetujui**: total pokok {format_rupiah(total_taksiran)}, total bunga 2%/bln = {format_rupiah(total_bunga_pokok)}/bulan.")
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
            lines.append(f"  * Bunga per bulan (2%): {format_rupiah(bunga_pokok)}/bulan")
            lines.append(f"  * Total bunga selama {bulan} bulan: {format_rupiah(total_bunga_pokok)}")
            lines.append(f"  * Total biaya tebus pada bulan ke-{bulan} (pokok + bunga belum dibayar, tanpa denda): {format_rupiah(tebus_pokok)}")
            lines.append(f"- Skenario B — Jika {format_rupiah(nominal)} adalah **Nilai Taksiran Barang** ({pct_int}% — {item_label}):")
            lines.append(f"  * Pinjaman maksimal ({pct_int}% dari taksiran): {format_rupiah(max_loan)} | Pinjaman minimal: {format_rupiah(min_loan)}")
            lines.append(f"  * Jika ambil pinjaman maksimal {format_rupiah(max_loan)}: bunga = {format_rupiah(bunga_max)}/bulan, total tebus di bulan ke-{bulan} = {format_rupiah(tebus_max)}")

        return "\n".join(lines)

    def _format_history(self, user_id: str) -> str:
        history = self.chat_histories[user_id][-6:]
        if not history:
            return "(Belum ada percakapan sebelumnya)"
        lines = []
        for turn in history:
            role = "Nasabah" if turn["role"] == "user" else "CS KSP Cempaka"
            lines.append(f"{role}: {turn['text']}")
        return "\n".join(lines)

    def _call_gemini(
        self, prompt: str, images: list[tuple[bytes, str]] | None = None
    ) -> tuple[str | None, str]:
        if not self.gemini_client:
            return None, "no_api_key"

        candidate_models = [
            "gemini-3.5-flash-lite",
            "gemini-3.8-flash",
            "gemini-3.1-flash-lite",
        ]
        contents = prompt
        if images:
            contents = [
                *(types.Part.from_bytes(data=data, mime_type=mime) for data, mime in images),
                prompt + CATATAN_FOTO,
            ]
        last_err = ""
        for model_name in candidate_models:
            for attempt in range(2):
                try:
                    response = self.gemini_client.models.generate_content(
                        model=model_name,
                        contents=contents,
                        config=types.GenerateContentConfig(
                            temperature=0.35,
                            max_output_tokens=650,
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
        """Fallback bersih & ramah tanpa membocorkan header/kode internal."""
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
        self.chat_histories[user_id].append({"role": "user", "text": user_msg})
        self.chat_histories[user_id].append({"role": "assistant", "text": bot_reply})
        if len(self.chat_histories[user_id]) > 12:
            self.chat_histories[user_id] = self.chat_histories[user_id][-12:]

    def reply(
        self,
        user_message: str,
        user_id: str,
        transaction_context: str | None = None,
        images: list[tuple[bytes, str]] | None = None,
    ) -> dict:
        """`images` = [(isi, mime)] foto lampiran anggota (maks 2); ikut ke Gemini di semua jalur."""
        if not user_id or not str(user_id).strip():
            raise ValueError("user_id wajib diisi dan tidak boleh kosong.")

        if not user_message or not user_message.strip():
            return {
                "intent": "invalid_input",
                "source": "validation",
                "reply": "Halo! Ada yang bisa saya bantu seputar layanan gadai di KSP Cempaka Charta Sejahtera?",
            }

        user_id = str(user_id).strip()
        def gemini(prompt: str) -> tuple[str | None, str]:
            return self._call_gemini(prompt, images)
        history_text = self._format_history(user_id)
        cleaned = clean_text(user_message)
        has_tx_ctx = bool(transaction_context and str(transaction_context).strip())

        # 1. Klasifikasi Intent (termasuk aturan pengaman keluhan, transaksi pribadi, & simulasi)
        intent = self.classify_intent(
            user_message,
            user_id=user_id,
            has_transaction_context=has_tx_ctx,
        )

        # 2. Jalur Guardrail Out-of-Context
        if intent == "di_luar_konteks":
            guardrail_prompt = f"""Kamu adalah staf Customer Service KSP Cempaka Charta Sejahtera (koperasi gadai barang) yang hangat, ramah untuk orang awam, dan tidak kaku seperti robot.

RIWAYAT PERCAKAPAN:
{history_text}

PESAN USER TERBARU: "{user_message}"

INSTRUKSI:
- Jika user hanya menyapa ringan ("halo", "pagi", "makasih", "oke paham"), balas dengan hangat dan tawarkan bantuan dengan bahasa sehari-hari.
- Jika user bertanya topik di luar layanan gadai/koperasi, tolak dengan sopan, santai, dan tidak menggurui (maksimal 2 kalimat), lalu arahkan kembali ke bantuan gadai barang, cek syarat, atau simulasi bunga."""

            llm_text, model_used = gemini(guardrail_prompt)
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

        # 3. Jalur Keluhan Nasabah (minta maaf & tawarkan eskalasi via tombol UI, tanpa meminta nomor HP)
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

            llm_text, model_used = gemini(complaint_prompt)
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

        # 4. Jalur Cek Status Transaksi (mendukung transaction_context real-time dari backend)
        if intent == "status_transaksi":
            if has_tx_ctx:
                tx_prompt = f"""Kamu adalah CS KSP Cempaka Charta Sejahtera. Jelaskan status transaksi nasabah di bawah ini dengan bahasa sehari-hari yang ramah dan jelas.
DATA TRANSAKSI NASABAH:
{transaction_context}

PERTANYAAN NASABAH: {user_message}"""
                llm_text, model_used = gemini(tx_prompt)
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

        # 5. Jalur Utama: Hybrid RAG + Kalkulator Multi-Barang + Bahasa Ramah Orang Awam
        search_query = user_message
        if len(cleaned.split()) <= 7 and self.chat_histories[user_id]:
            search_query = f"{self.chat_histories[user_id][-2]['text']} {user_message}"

        context = self.retrieve_context(search_query, top_k=4)
        math_note = self._compute_pawn_math(user_message, history_text)

        rag_prompt = f"""Kamu adalah staf Customer Service resmi KSP Cempaka Charta Sejahtera yang sangat ramah, sabar, dan pandai menjelaskan aturan gadai kepada **orang awam** dengan bahasa sehari-hari yang sederhana.

ATURAN KETAT (WAJIB DIPATUHI):
1. Jawab HANYA berdasarkan fakta pada REFERENSI RESMI dan HASIL KALKULATOR PASTI di bawah.
2. JANGAN PERNAH MENGARANG aturan atau pengecualian yang tidak tertulis di referensi! Contoh: jika referensi hanya menyebut "KTP asli" dan tidak menyebut soal resi KTP, SIM, atau Kartu Keluarga, katakan dengan jujur bahwa syarat wajibnya adalah **KTP asli** dan arahkan nasabah konfirmasi ke pengurus kantor jika KTP fisiknya belum jadi.
3. Jelaskan istilah koperasi dengan bahasa sederhana agar orang awam langsung paham ("nilai taksiran" = perkiraan harga barang setelah dicek pengurus; "pokok pinjaman" = uang tunai yang diterima nasabah).
4. Jika ada HASIL KALKULATOR PASTI di bawah, **WAJIB cantumkan semua angka simulasi tepat dari hasil kalkulator** (baik Skenario Pokok Pinjaman maupun Skenario Nilai Taksiran beserta bunga per bulan dan total tebusannya) agar nasabah mendapat rincian lengkap.
5. Jangan pernah menampilkan kode internal dokumen seperti "[K-11]" atau "faq_cadangan.csv".
6. Akhiri dengan 1 tawaran bantuan lanjutan yang relevan.

---
RIWAYAT PERCAKAPAN SEBELUMNYA:
{history_text}

INTENT TERDETEKSI: {intent}
{math_note}

REFERENSI RESMI KSP CEMPAKA CHARTA SEJAHTERA:
{context}

PERTANYAAN NASABAH TERBARU: {user_message}
JAWABAN CS KSP CEMPAKA:"""

        llm_text, model_used = gemini(rag_prompt)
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
    print(f"=== CS VIRTUAL KSP CEMPAKA V2.5 AKTIF [Vector: {bot.embedding_mode}] ===")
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