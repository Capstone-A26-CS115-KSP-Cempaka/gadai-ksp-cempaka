# Layanan AI (folder `ai-service/`)

Layanan **FastAPI** untuk asisten virtual (klasifikasi intent + hybrid RAG + kalkulator gadai deterministik + identifikasi visual barang), analisis sentimen, dan prediksi risiko tunggakan pada sistem **KSP Cempaka Charta Sejahtera**.
Hanya dipanggil oleh `backend/` dengan header `X-API-Key` (opsional saat development lokal). Front-end tidak boleh memanggilnya langsung.

**Penanggung jawab:** Danillah Albarrona Faza Darmagama (Gen AI — Virtual Assistant), Patrich Moratti Manurung (Model Prediksi Risiko Tunggakan).

## Teknologi (Dokumen Kebutuhan v2.3 bagian 11.2)

Python, FastAPI, Pydantic, Uvicorn, scikit-learn, FAISS (`faiss-cpu`), joblib, pandas, numpy, Google Gemini API (`gemini-embedding-001`, `gemini-3.5-flash-lite`, `gemini-3.8-flash`).  
Deploy: Hugging Face Spaces (Docker, CPU basic) atau Render.

## Endpoint (Kontrak API, selaras dengan `../docs/openapi.yaml`)

| Endpoint | Fungsi |
|---|---|
| `POST /api/v1/assistant/intent` | Klasifikasi intent pertanyaan nasabah ke 6 kelas resmi |
| `POST /api/v1/assistant/chat` | Jawaban asisten virtual hybrid RAG + kalkulator simulasi (mendukung `rates_override`) + multi-turn memory & fallback |
| `POST /api/v1/assistant/chat/image` | Identifikasi awal 1–4 foto barang jaminan (validasi *magic bytes*, kategori resmi, kondisi fisik, *follow-up template*, lalu arahkan ke menu **Cek Barang** backend) |
| `POST /api/v1/sentiment` | Sentimen ulasan (Could) |
| `POST /api/v1/prediction/next-action` | Prediksi risiko tunggakan gadai aktif satu anggota: `probabilitas_menunggak` + `label_risiko` (tinggi/sedang/rendah) + `alasan` |
| `GET /health`, `GET /docs` | Cek status layanan (`vector_mode`, `knowledge_chunks`) dan dokumentasi Swagger UI |

## Ketentuan Model (v2.3)

- **Intent asisten (6 kelas resmi):** `ketentuan_gadai`, `jenis_barang`, `cara_tebus`, `status_transaksi`, `keluhan`, `di_luar_konteks`.
- **Prediksi tunggakan:** satu hasil per gadai per periode; back-end menyimpannya di tabel `PrediksiTunggakan` (bukan `PrediksiAksi`). Rincian di bagian "Modul Prediksi Tunggakan" di bawah.

---

## Dokumentasi Modul Prediksi Tunggakan (Data Science — Patrich Moratti)

Model LightGBM v2 (`lgbm-2.0`) memperkirakan peluang sebuah gadai **menunggak pada jatuh tempo berikutnya** (bunga bulan itu belum dibayar sampai akhir hari jatuh tempo). Kode di `app/ds_prediksi_tunggakan/`, laporan di `reports/ds_prediksi_tunggakan/` (`model/ringkasan_model.md`, `evaluasi/ringkasan_evaluasi.md`). Hasil data uji 2026: PR-AUC 0,753; label tinggi 88,54% benar menunggak; label tinggi + sedang menangkap 78,14% tunggakan; selisih kalibrasi 1,44 poin.

**Permintaan** (satu anggota; backend mengirim data mentah, ai-service menghitung fitur):

```json
{
  "waktu_prediksi": "2026-11-29T10:15:00+07:00",
  "anggota": { "kode": "AG-0012", "tanggal_daftar": "2023-02-01T09:00:00+07:00" },
  "gadai": [
    { "kode": "GD-2609-0456", "tanggal_gadai": "2026-09-15T09:00:00+07:00", "tanggal_tebus": null, "tanggal_lelang": null,
      "jenis_barang": "Motor", "pinjaman_diminta": 5000000, "pinjaman_disetujui": 4500000, "pinjaman_maks_acuan": 5200000 }
  ],
  "pembayaran": [ { "kode_gadai": "GD-2609-0456", "tanggal_bayar": "2026-10-14T11:00:00+07:00", "bulan_sampai": 1 } ],
  "target": ["GD-2609-0456"]
}
```

- `gadai`: semua gadai anggota, termasuk yang sudah ditebus/dilelang. `pembayaran`: hanya yang berstatus valid.
- `waktu_prediksi` dan `target` boleh dikosongkan (bawaan: sekarang, dan semua gadai yang masih aktif).
- Waktu boleh dengan zona apa pun (mis. `...Z` dari Prisma); tanpa zona dianggap WIB.
- Sejak v2, `anggota.kecamatan` tidak dipakai lagi. Bila masih dikirim (backend lama), kolom itu diabaikan.

**Jawaban** (nama kolom = kolom tabel `PrediksiTunggakan`):

```json
{
  "versi_model": "lgbm-2.0",
  "waktu_prediksi": "2026-11-29T10:15:00+07:00",
  "prediksi": [
    { "kode": "GD-2609-0456", "bulan_ke": 3, "periode": "2026-11-16", "jatuh_tempo_target": "2026-12-15",
      "probabilitas_menunggak": 0.757, "label_risiko": "tinggi",
      "alasan": "Tunggakan 1 bulan · telat 6 dari 12" }
  ]
}
```

- Yang diprediksi: **jatuh tempo berikutnya yang belum lewat dan belum dibayar**. Bunga bulan ini sudah dibayar lebih awal → bulan berikutnya.
- `periode` = awal periode jatuh tempo itu. Simpan per `transaksi_id + periode`; prediksi ulang dalam periode yang sama menimpa baris itu.
- `label_risiko`: tinggi ≥ 0,75 (hampir pasti telat) · sedang 0,16 sampai < 0,75 · rendah < 0,16.
- `alasan`: paling banyak 2 fakta perilaku bayar. Tinggi/sedang menyebut yang menaikkan risiko; rendah menyebut kenapa aman (mis. "Tanpa tunggakan · tidak pernah telat"). Ditulis dengan hitungan jatuh tempo ("telat 6 dari 12", "telat 3 dari 6 terakhir"), bukan persen, dan tampil apa adanya di halaman Pemantauan.
- Galat: `401` kunci API salah, `422` data tidak valid (mis. target sudah ditebus), `503` model tidak bisa dimuat.

**Model dan tes:** berkas `models/ds_prediksi_tunggakan_v2_produksi.joblib` (ubah lewat env `DS_MODEL_PREDIKSI`). Latih ulang: `python scripts/ds_prediksi_tunggakan_latih.py --produksi`. Tes: `pip install -r requirements.txt -r requirements-ds.txt`, lalu `python -m pytest tests/ds_prediksi_tunggakan`.

---

## Dokumentasi Modul Asisten Virtual (Gen AI — Danillah Albarrona)

### 1. Masalah yang Diselesaikan
Nasabah dan masyarakat awam sering mengalami kebingungan mengenai aturan gadai koperasi (misalnya salah mengira bunga 2%/bulan sebagai 8%, bingung menghitung batas pinjaman minimal 90% dan maksimal 70%–85% berdasarkan kategori barang, syarat dokumen barang atas nama keluarga, serta perhitungan biaya tebus multi-bulan). Modul ini menghadirkan CS Virtual 24/7 yang ramah orang awam, membantu identifikasi awal barang dari foto sebelum diarahkan ke master data **Cek Barang**, bebas halusinasi angka (via kalkulator deterministik), serta tahan terhadap gangguan API eksternal (via *natural fallback*).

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

### 4. Identifikasi Visual Barang & Sinkronisasi Cek Barang
- Endpoint `POST /api/v1/assistant/chat/image` (serta helper `assistant.analyze_collateral_images()`) menerima hingga 4 foto (`file`, `file_2`, `file_3`, `file_4`, masing-masing maks 5 MB) yang divalidasi menggunakan pemeriksaan *magic bytes* biner asli (`JPEG`, `PNG`, `WEBP`).
- Gemini Vision (`gemini-3.5-flash-lite`) mengklasifikasikan setiap barang ke dalam enum kategori resmi (`emas`, `elektronik_gadget`, `sepeda`, `elektronik_rumah_tangga`), merangkum kondisi fisik utama, dan menyediakan `followup_template` spesifikasi barang.
- Seluruh perhitungan nominal nilai taksiran dan plafon pinjaman tetap berpusat pada master data backend melalui menu **Cek Barang** agar tidak terjadi selisih harga antara asisten dan daftar harga koperasi.

### 5. Uji 10 Pertanyaan di Luar Konteks (*Out-of-Context Guardrail*)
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

### 6. Catatan Teknis & Batasan Operasional
- **Manajemen Memori Sesi (*Bounded In-Memory*):** Riwayat chat multi-turn per `user_id` disimpan menggunakan `OrderedDict` berkapasitas maksimal **500 sesi aktif** (LRU eviction, 12 pesan terakhir per sesi). Riwayat akan tereset apabila layanan `ai-service` di-restart dan belum dibagikan antar-worker jika Uvicorn dijalankan dengan `--workers > 1`.
- **Sinkronisasi Cache Vektor:** File `models/vector_cache.npz` menyimpan hash SHA-256 dari konten `ketentuan_gadai.md` dan `faq_cadangan.csv` sehingga embedding otomatis dihitung ulang ketika isi dokumen berubah meskipun jumlah potongannya tetap.
- **Konfigurasi Persentase & Bunga Kalkulator:** Angka plafon taksiran per kategori barang (85%/80%/75%/70%) dan suku bunga 2%/bulan menggunakan default `PAWN_MONTHLY_RATE`, namun backend dapat mengirimkan angka aktual dari tabel Parameter Gadai melalui parameter opsional `rates_override` pada payload `/api/v1/assistant/chat`.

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
cp .env.example .env  # Windows: copy .env.example .env
uvicorn app.main:app --reload --port 8000
```

Isi `.env`:

| Variabel | Wajib | Keterangan |
|---|---|---|
| `GEMINI_API_KEY` | untuk asisten | Kunci Google AI Studio. Prediksi tunggakan tidak membutuhkannya. |
| `APP_ENV` | tidak | `local` (bawaan) = `AI_SERVICE_API_KEY` boleh kosong; selain itu wajib diisi. |
| `AI_SERVICE_API_KEY` | di luar lokal | Kunci header `X-API-Key`. **Harus sama persis** dengan `AI_SERVICE_API_KEY` di `backend/.env`; bila beda, backend mendapat `401` dan mencatat `ai-service ... menjawab 401`. |
| `ALLOWED_ORIGINS` | tidak | Origin CORS dipisah koma; kosong = tertutup (cukup dipanggil backend). |
| `DS_MODEL_PREDIKSI` | tidak | Lokasi berkas model prediksi; bawaan `models/ds_prediksi_tunggakan_v2_produksi.joblib`. |

Lalu di `backend/.env` isi `AI_SERVICE_URL=http://localhost:8000` dengan kunci yang sama, restart backend, dan jalankan `npm run prediksi:harian` untuk pengisian prediksi pertama.

> `.env` dibaca saat server mulai. Setelah mengubahnya, hentikan uvicorn (Ctrl + C) lalu jalankan lagi; `--reload` tidak membaca ulang `.env`.