# Layanan AI (folder `ai-service/`)

Layanan **FastAPI** untuk asisten virtual (klasifikasi intent + hybrid RAG + kalkulator gadai deterministik + *Multimodal Vision Appraisal*), analisis sentimen, dan prediksi risiko tunggakan pada sistem **KSP Cempaka Charta Sejahtera**.
Hanya dipanggil oleh `backend/` dengan header `X-API-Key` (opsional saat development lokal). Front-end tidak boleh memanggilnya langsung.

**Penanggung jawab:** Danillah Albarrona Faza Darmagama (Gen AI — Virtual Assistant), Patrich Moratti Manurung (Model Prediksi Risiko Tunggakan).

## Teknologi (Dokumen Kebutuhan v2.3 bagian 11.2)

Python, FastAPI, Pydantic, Uvicorn, scikit-learn, FAISS (`faiss-cpu`), joblib, pandas, numpy, Google Gemini API (`gemini-embedding-001`, `gemini-3.5-flash-lite`, `gemini-3.8-flash`).  
Deploy: Hugging Face Spaces (Docker, CPU basic) atau Render.

## Endpoint (Kontrak API, selaras dengan `../docs/openapi.yaml`)

| Endpoint | Fungsi |
|---|---|
| `POST /api/v1/assistant/intent` | Klasifikasi intent pertanyaan nasabah ke 6 kelas resmi |
| `POST /api/v1/assistant/chat` | Jawaban asisten virtual hybrid RAG + kalkulator simulasi + multi-turn memory & fallback |
| `POST /api/v1/assistant/chat/image` | Analisis 1–4 foto barang jaminan sekaligus (beda kategori) + estimasi taksiran & *follow-up template* siap isi |
| `GET /api/v1/assistant/config/rates` | Melihat konfigurasi suku bunga bulanan dan persentase plafon kategori aktif saat ini |
| `POST /api/v1/assistant/config/rates` | Memperbarui suku bunga bulanan dan/atau persentase plafon kategori secara *real-time* tanpa *restart* server |
| `POST /api/v1/sentiment` | Sentimen ulasan (Could) |
| `POST /api/v1/prediction/next-action` | Prediksi risiko tunggakan per gadai aktif: `probabilitas_menunggak` + `label_risiko` (tinggi/sedang/rendah) |
| `GET /health`, `GET /docs` | Cek status layanan (`vector_mode`, `knowledge_chunks`) dan dokumentasi Swagger UI |

## Ketentuan Model (v2.3 & Ekstensi Gen AI v2.9)

- **Intent asisten (6 kelas teks + 1 rute visual):** `ketentuan_gadai`, `jenis_barang`, `cara_tebus`, `status_transaksi`, `keluhan`, `di_luar_konteks`, serta `estimasi_gambar` (khusus endpoint `/api/v1/assistant/chat/image`).
- **Prediksi tunggakan:** satu hasil per transaksi per periode; back-end menyimpannya di tabel `PrediksiTunggakan` (bukan `PrediksiAksi`). Contoh respons:
  `{"predictions":[{"transaksi_id":1,"label_risiko":"tinggi","probabilitas_menunggak":0.78,"alasan":"2 kali telat"}],"model_version":"rf-1.0"}`

---

## Dokumentasi Modul Asisten Virtual (Gen AI — Danillah Albarrona)

### 1. Masalah yang Diselesaikan
Nasabah dan masyarakat awam sering mengalami kebingungan mengenai aturan gadai koperasi (misalnya salah mengira bunga 2%/bulan sebagai 8%, bingung menghitung batas pinjaman minimal 90% dan maksimal 70%–85% berdasarkan kategori barang, syarat dokumen barang atas nama keluarga, perhitungan biaya tebus multi-bulan, hingga perkiraan nilai taksiran awal sebelum datang ke kantor). Modul ini menghadirkan CS Virtual 24/7 yang ramah orang awam, mendukung pengecekan foto barang secara otomatis, bebas halusinasi angka (via kalkulator deterministik), serta tahan terhadap gangguan API eksternal (via *natural fallback*).

### 2. Sumber Data Pengetahuan & Pelatihan
- **`data/asisten/ketentuan_gadai.md`**: Dokumen aturan resmi KSP Cempaka Charta Sejahtera (kategori barang, persentase plafon pinjaman, suku bunga 2%/bulan, aturan jatuh tempo, masa tenggang, dan metode pembayaran).
- **`data/asisten/faq_cadangan.csv`**: Dataset tanya-jawab terkurasi tim (`status == final_tim`) beserta dataset latih *intent* 6 kelas (527 baris setelah penambahan data kontrastif).

### 3. Perbandingan Model & Metrik Evaluasi (`notebooks/01_train_intent.ipynb`)
Dilakukan eksperimen pembandingan antara model *baseline* dan model *tuned* menggunakan `GridSearchCV` (5-Fold Stratified Cross-Validation):

| Model | Fitur & Hyperparameter | Accuracy | Macro F1 | F1 `jenis_barang` | F1 `ketentuan_gadai` |
|---|---|---|---|---|---|
| **Baseline LinearSVC** | Word TF-IDF `(1,2)` standar | 73.33% | 0.7251 | 0.81 | 0.48 |
| **Tuned Hybrid LinearSVC (Final)** | `FeatureUnion` Word `(1,2)` (2000) + Char `char_wb (3,5)` (7000), `C=1.0`, data kontrastif | **74.53%** | **0.7254** | **0.94** | **0.80** |

Artefak model disimpan ringan (< 1 MB) di `models/intent_model.joblib` beserta *cache* vektor dokumen terverifikasi SHA-256 di `models/vector_cache.npz`.

### 4. Fitur Lanjutan & Kontrak Integrasi Backend

#### A. Multimodal Multi-Item Vision Appraisal (`POST /api/v1/assistant/chat/image`)
- **Format Request:** `multipart/form-data` dengan field:
  - `user_id` (`string`, wajib — samakan dengan `user_id` pada endpoint chat teks agar konteks nominal foto terbawa ke simulasi lanjutan).
  - `message` (`string`, opsional — catatan tambahan nasabah).
  - `file` (`binary`, wajib — JPG, PNG, atau WEBP, maksimal 5 MB).
  - `file_2`, `file_3`, `file_4` (`binary`, opsional — mendukung hingga 4 foto sekaligus termasuk barang dengan kategori berbeda).
- **Alur Analisis & Follow-Up Interaktif:**
  1. Gemini Vision (`gemini-3.8-flash` dengan fallback `gemini-3.5-flash-lite`) mengekstrak seluruh objek fisik secara terpisah per barang ke dalam skema JSON terstruktur (`MultiVisualAppraisalSchema`) dengan `temperature=0.0`.
  2. Kalkulator Python menghitung rentang taksiran pasar, plafon pinjaman sesuai kategori (`85%` emas, `80%` gadget/motor, `75%` sepeda, `70%` elektronik rumah tangga), bunga bulanan aktif, serta total gabungan (dengan catatan 1 transaksi gadai per 1 barang).
  3. Respons mengembalikan field `followup_template` berisi format isian singkat per barang (merek/tipe, kapasitas, kondisi fungsi, kelengkapan). Saat nasabah mengisi dan mengirim ulang template tersebut lewat `POST /api/v1/assistant/chat`, asisten otomatis memperbarui estimasi taksiran dan plafon pinjamannya.

#### B. Konfigurasi Tarif & Suku Bunga Dinamis (`GET` & `POST /api/v1/assistant/config/rates`)
- Memungkinkan backend/pengurus koperasi mengubah suku bunga bulanan (`monthly_interest_rate`) dan persentase plafon kategori (`category_percentages`) secara *real-time* di memori server tanpa *restart*, sekaligus mendukung override awal melalui environment variable `PAWN_MONTHLY_RATE`.
- Contoh payload `POST /api/v1/assistant/config/rates`:
  ```json
  {
    "monthly_interest_rate": 0.02,
    "category_percentages": {
      "emas": 0.85,
      "elektronik_gadget": 0.80,
      "sepeda": 0.75,
      "elektronik_rumah_tangga": 0.70
    }
  }

### 6. Catatan Teknis & Batasan Operasional
- **Manajemen Memori Sesi (*Bounded In-Memory*):** Riwayat percakapan multi-turn per `user_id` (termasuk konteks nominal hasil foto) disimpan menggunakan `OrderedDict` dengan batas maksimal **500 sesi aktif** (LRU eviction) dan 12 pesan terakhir per sesi untuk mencegah *memory leak*. Riwayat akan tereset apabila server di-restart dan belum dibagikan antar-worker jika dijalankan dengan `--workers > 1`.
- **Sinkronisasi Cache Vektor:** File `models/vector_cache.npz` menyimpan hash SHA-256 dari konten `ketentuan_gadai.md` dan `faq_cadangan.csv` sehingga embedding otomatis dihitung ulang ketika isi dokumen berubah meskipun jumlah potongannya tetap.
- **Konfigurasi Tarif Dinamis:** Nilai persentase kategori dan suku bunga bulanan kini dapat diubah sewaktu-waktu melalui endpoint `/api/v1/assistant/config/rates`, dan akan kembali ke nilai default (`DEFAULT_RATES_CONFIG` / `PAWN_MONTHLY_RATE`) apabila server di-restart.

---

## Cara Menjalankan Layanan Secara Lokal

```bash
cd ai-service
python -m venv venv

# Aktifkan virtual environment:
# Windows:
venv\Scripts\activate
# macOS / Linux:
source venv/bin/activate

pip install -r requirements.txt
cp .env.example .env  # Isi GEMINI_API_KEY

# Jalankan server API FastAPI:
uvicorn app.main:app --reload --port 8000

# Atau uji cepat lewat mode terminal interaktif (CLI):
python app/chatbot.py