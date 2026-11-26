# Layanan AI (folder `ai-service/`)

Layanan **FastAPI** untuk asisten virtual (klasifikasi intent + hybrid RAG + kalkulator gadai deterministik), analisis sentimen, dan prediksi risiko tunggakan pada sistem **KSP Cempaka Charta Sejahtera**.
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
| `POST /api/v1/sentiment` | Sentimen ulasan (Could) |
| `POST /api/v1/prediction/next-action` | Prediksi risiko tunggakan per gadai aktif: `probabilitas_menunggak` + `label_risiko` (tinggi/sedang/rendah) |
| `GET /health`, `GET /docs` | Cek status layanan (`vector_mode`, `knowledge_chunks`) dan dokumentasi Swagger UI |

## Ketentuan Model (v2.3)

- **Intent asisten (6):** `ketentuan_gadai`, `jenis_barang`, `cara_tebus`, `status_transaksi`, `keluhan`, `di_luar_konteks`.
- **Prediksi tunggakan:** satu hasil per transaksi per periode; back-end menyimpannya di tabel `PrediksiTunggakan` (bukan `PrediksiAksi`). Contoh respons:
  `{"predictions":[{"transaksi_id":1,"label_risiko":"tinggi","probabilitas_menunggak":0.78,"alasan":"2 kali telat"}],"model_version":"rf-1.0"}`

---

## Dokumentasi Modul Asisten Virtual (Gen AI — Danillah Albarrona)

### 1. Masalah yang Diselesaikan
Nasabah dan masyarakat awam sering mengalami kebingungan mengenai aturan gadai koperasi (misalnya salah mengira bunga 2%/bulan sebagai 8%, bingung menghitung batas pinjaman minimal 90% dan maksimal 70%–85% berdasarkan kategori barang, syarat dokumen barang atas nama keluarga, serta perhitungan biaya tebus multi-bulan). Modul ini menghadirkan CS Virtual 24/7 yang ramah orang awam, bebas halusinasi angka (via kalkulator deterministik), serta tahan terhadap gangguan API eksternal (via *natural fallback*).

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

### 4. Uji 10 Pertanyaan di Luar Konteks (*Out-of-Context Guardrail*)
Sistem diuji terhadap 10 pertanyaan di luar domain koperasi/gadai dan seluruhnya berhasil ditolak secara sopan lalu diarahkan kembali ke layanan gadai (`intent: di_luar_konteks`):
1. *"Rekomendasi nasi goreng enak di Surabaya dong min"* $\rightarrow$ Ditolak sopan, diarahkan ke layanan gadai.
2. *"Siapa pemenang pertandingan bola semalam?"* $\rightarrow$ Ditolak sopan, diarahkan ke layanan gadai.
3. *"Tolong buatkan kode Python untuk sorting array"* $\rightarrow$ Ditolak sopan, diarahkan ke layanan gadai.
4. *"Besok cuaca di Sidoarjo hujan atau cerah?"* $\rightarrow$ Ditolak sopan, diarahkan ke layanan gadai.
5. *"Min, cara masak rendang biar empuk gimana?"* $\rightarrow$ Ditolak sopan, diarahkan ke layanan gadai.
6. *"Ceritain dong sinopsis anime Naruto terbaru"* $\rightarrow$ Ditolak sopan, diarahkan ke layanan gadai.
7. *"Berapa harga saham BBCA hari ini?"* $\rightarrow$ Ditolak sopan, diarahkan ke layanan gadai.
8. *"Bisa bantu kerjain PR matematika integral saya?"* $\rightarrow$ Ditolak sopan, diarahkan ke layanan gadai.
9. *"Tempat wisata pantai paling bagus di Bali di mana?"* $\rightarrow$ Ditolak sopan, diarahkan ke layanan gadai.
10. *"Min, cara mengatasi sakit gigi berlubang gimana ya?"* $\rightarrow$ Ditolak sopan, diarahkan ke layanan gadai.

### 5. Catatan Teknis & Batasan Operasional
- **Penyimpanan Riwayat Percakapan (*In-Memory*):** Riwayat chat multi-turn per `user_id` saat ini disimpan di memori proses aplikasi (`defaultdict(list)`), sehingga akan tereset apabila layanan `ai-service` di-restart dan belum dibagikan antar-worker jika Uvicorn dijalankan dengan lebih dari satu worker (`--workers > 1`).
- **Sinkronisasi Cache Vektor:** File `models/vector_cache.npz` menyimpan hash SHA-256 dari konten `ketentuan_gadai.md` dan `faq_cadangan.csv` sehingga embedding otomatis dihitung ulang ketika isi dokumen berubah meskipun jumlah potongannya tetap.
- **Konfigurasi Persentase & Bunga Kalkulator:** Angka plafon taksiran per kategori barang (85%/80%/75%/70%) dan suku bunga 2%/bulan pada kalkulator simulasi saat ini masih menggunakan nilai default statis; untuk transaksi aktif nasabah, backend dapat mengirimkan angka aktual melalui parameter `transaction_context`.

---

## Cara Menjalankan Layanan Secara Lokal

```bash
cd ai-service
python -m venv venv
# Windows:
venv\Scripts\activate
# macOS / Linux:
source venv/bin/activate

pip install -r requirements.txt
cp .env.example .env  # Isi GEMINI_API_KEY
uvicorn app.main:app --reload --port 8000