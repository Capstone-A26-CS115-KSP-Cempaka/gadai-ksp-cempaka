# Layanan AI (folder `ai-service/`)

Layanan **FastAPI** untuk asisten virtual (klasifikasi intent + RAG), analisis sentimen, dan prediksi risiko tunggakan.
Hanya dipanggil oleh `backend/` dengan header `X-API-Key`. Front-end tidak boleh memanggilnya langsung.

**Penanggung jawab:** Danillah Albarrona (Gen AI), Patrich Moratti Manurung (model prediksi).

## Teknologi (Dokumen Kebutuhan v2.3 bagian 11.2)

Python, FastAPI, Pydantic, Uvicorn, scikit-learn, sentence-transformers, ChromaDB/FAISS, joblib, Google Gemini API.
Deploy: Hugging Face Spaces (Docker, CPU basic) atau Render.

## Endpoint (DRAF kontrak API, lihat `../docs/openapi.yaml`)

| Endpoint | Fungsi |
|---|---|
| `POST /api/v1/assistant/intent` | klasifikasi intent pertanyaan |
| `POST /api/v1/assistant/chat` | jawaban RAG + sumber, dengan fallback |
| `POST /api/v1/sentiment` | sentimen ulasan (Could) |
| `POST /api/v1/prediction/next-action` | prediksi risiko tunggakan per gadai aktif: `probabilitas_menunggak` + `label_risiko` (tinggi/sedang/rendah) |
| `GET /health`, `GET /docs` | cek layanan dan Swagger |

## Ketentuan model (v2.3)

- **Intent asisten (6):** `ketentuan_gadai`, `jenis_barang`, `cara_tebus`, `status_transaksi`, `keluhan`, `di_luar_konteks`.
- **Prediksi tunggakan:** satu hasil per transaksi per periode; back-end menyimpannya di tabel `PrediksiTunggakan` (bukan `PrediksiAksi`). Contoh respons:
  `{"predictions":[{"transaksi_id":1,"label_risiko":"tinggi","probabilitas_menunggak":0.78,"alasan":"2 kali telat"}],"model_version":"rf-1.0"}`

## Yang perlu disiapkan tim di folder ini

- `requirements.txt`, `app/main.py`, `.env.example` (tanpa kunci asli)
- Notebook/script pelatihan model di `training/`
- File model besar **tidak** di-commit; cantumkan tautan unduhnya di README ini
- README wajib memuat: masalah yang diselesaikan, perbandingan minimal 2 model, metrik, sumber data, uji 10 pertanyaan di luar konteks
