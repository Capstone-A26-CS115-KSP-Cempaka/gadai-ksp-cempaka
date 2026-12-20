# Platform Pencatatan dan Pemantauan Transaksi Gadai · KSP Cempaka

## Deskripsi singkat proyek

Platform pencatatan dan pemantauan transaksi gadai yang terpusat untuk **KSP Cempaka Charta Sejahtera**, agar pelayanan koperasi lebih cepat, akurat, dan transparan.
Capstone Asah 2026, tim **UPN Terbang (A26-CS115)**.

Anggota mengajukan dan memantau gadai lewat website, Pengurus memproses pengajuan sampai penebusan, dan Pemilik melihat kondisi usaha. Dua fitur memakai machine learning: **asisten virtual** untuk pertanyaan seputar gadai dan **prediksi risiko tunggakan** untuk gadai yang aktif.

Aplikasi online: https://gadai-ksp-cempaka.vercel.app

### Fitur utama

| Peran | Yang bisa dilakukan |
|---|---|
| **Anggota** | Daftar dengan unggah KTP, ajukan gadai online, pantau gadai dan tagihan, bertanya ke asisten virtual |
| **Pengurus** | Verifikasi anggota, review pengajuan, peninjauan barang, catat pembayaran dan penebusan, pantau risiko |
| **Pemilik** | Melihat ringkasan, laporan, dan dasbor analitik (hanya baca) |

## Petunjuk setup environment

### 1. Yang perlu dipasang

| Kebutuhan | Versi | Untuk |
|---|---|---|
| [Git](https://git-scm.com) | terbaru | mengambil kode |
| [Node.js](https://nodejs.org) | 20.19 ke atas (20.x) atau 22.12 ke atas | `backend/` dan `frontend/` |
| [Python](https://www.python.org) | disarankan 3.14 (sama dengan server dan pelatihan model) | `ai-service/` |
| [Docker](https://www.docker.com) | terbaru | SQL Server lokal. Tidak perlu bila sudah punya SQL Server |

Untuk asisten virtual, siapkan juga kunci Gemini API dari [Google AI Studio](https://aistudio.google.com/apikey).

### 2. Ambil kode

```bash
git clone https://github.com/Capstone-A26-CS115-KSP-Cempaka/gadai-ksp-cempaka.git
cd gadai-ksp-cempaka
```

Semua perintah `cd` di bawah dimulai dari folder `gadai-ksp-cempaka`. Di Windows Command Prompt, ganti `cp` dengan `copy`.

### 3. Basis data (SQL Server lokal)

Ganti `IsiPasswordKuat123!` dengan password sendiri:

```bash
docker run --name gadai-sql -e "ACCEPT_EULA=Y" -e "MSSQL_SA_PASSWORD=IsiPasswordKuat123!" -p 1433:1433 -d mcr.microsoft.com/mssql/server:2022-latest
```

### 4. Back-end

```bash
cd backend
npm install
cp .env.example .env
```

Isi `backend/.env`:

| Variabel | Isi |
|---|---|
| `DATABASE_URL` | `sqlserver://localhost:1433;database=gadai;user=sa;password=PASSWORD_DI_LANGKAH_3;encrypt=true;trustServerCertificate=true` |
| `JWT_SECRET` | hasil `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `KTP_ENCRYPTION_KEY` | hasil `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `SEED_DEMO_PASSWORD` | kata sandi akun demo, buat sendiri, minimal 8 karakter |
| `AI_SERVICE_URL` | `http://localhost:8000` |
| `AI_SERVICE_API_KEY` | kosong untuk lokal. Bila diisi, harus sama dengan yang di `ai-service/.env` |

Variabel lain boleh memakai nilai bawaan. Lalu buat tabel dan isi data awal, **berurutan**:

```bash
npx prisma migrate deploy        # membuat tabel
npm run db:seed                  # katalog barang, parameter gadai, akun demo
npm run db:seed:data-science     # data historis koperasi (opsional)
npm run db:seed:sintetis         # lanjutan data sampai 10 Desember 2026 (opsional, setelah data historis)
```

### 5. Layanan AI

```bash
cd ai-service
python -m venv venv
venv\Scripts\activate            # Windows (CMD / PowerShell)
# Git Bash: source venv/Scripts/activate
# macOS / Linux: source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Isi `GEMINI_API_KEY` di `ai-service/.env`. Prediksi tunggakan tetap berjalan tanpa kunci ini.

### 6. Front-end

```bash
cd frontend
npm install
cp .env.example .env             # isinya sudah cocok untuk lokal
```

Folder `dashboard/` hanya berisi notebook analisis data, jadi tidak perlu disiapkan untuk memakai aplikasi.

## Tautan model ML

Berkas model sudah ikut di repo, jadi **tidak perlu diunduh terpisah** setelah `git clone`. Semuanya dimuat otomatis oleh `ai-service/`.

| Model | Kegunaan | Unduh |
|---|---|---|
| LightGBM `lgbm-2.0` | Prediksi risiko tunggakan | [ds_prediksi_tunggakan_v2_produksi.joblib](https://github.com/Capstone-A26-CS115-KSP-Cempaka/gadai-ksp-cempaka/raw/main/ai-service/models/ds_prediksi_tunggakan_v2_produksi.joblib) |
| TF-IDF + LinearSVC | Klasifikasi maksud pertanyaan di asisten | [intent_model.joblib](https://github.com/Capstone-A26-CS115-KSP-Cempaka/gadai-ksp-cempaka/raw/main/ai-service/models/intent_model.joblib) |

Bila diunduh manual, simpan di `ai-service/models/` dengan nama yang sama. Untuk memuat model di Python, jalankan dari folder `ai-service/` dengan venv aktif:

```python
import joblib

intent = joblib.load("models/intent_model.joblib")
print(intent.predict(["berapa bunga gadai per bulan?"]))

prediksi = joblib.load("models/ds_prediksi_tunggakan_v2_produksi.joblib")
print(prediksi["versi"], prediksi["fitur"])
```

Indeks pencarian asisten (TF-IDF + FAISS) dibangun otomatis dari `ai-service/data/asisten/` saat layanan AI menyala. Asisten juga memakai Gemini lewat API, jadi tidak ada berkas model Gemini yang perlu diunduh. Cara melatih, hasil evaluasi, dan batasan model ada di [ai-service/README.md](ai-service/README.md).

## Cara menjalankan aplikasi

Pastikan SQL Server menyala (`docker start gadai-sql`), lalu buka **tiga terminal** dari folder `gadai-ksp-cempaka`.

Terminal 1, layanan AI:

```bash
cd ai-service
venv\Scripts\activate            # Windows (CMD / PowerShell)
# Git Bash: source venv/Scripts/activate
# macOS / Linux: source venv/bin/activate
uvicorn app.main:app --port 8000
```

Terminal 2, back-end:

```bash
cd backend
npm run dev
```

Terminal 3, front-end:

```bash
cd frontend
npm run dev
```

Buka **http://localhost:5173**. Untuk memastikan tiap layanan menyala:

| Layanan | Alamat |
|---|---|
| Website | http://localhost:5173 |
| Back-end | http://localhost:3000/api/v1/health |
| Dokumentasi API | http://localhost:3000/api/docs |
| Layanan AI | http://localhost:8000/health |

Masuk dengan akun demo dari `npm run db:seed`. Kata sandinya adalah `SEED_DEMO_PASSWORD` yang diisi di `backend/.env`:

| Peran | Nama pengguna |
|---|---|
| Pengurus | `pengurus01` |
| Pemilik | `pemilik01` |
| Anggota (aktif) | `anggota01` |

Bila memakai data historis, hitung label risiko tunggakan pertama kali dengan layanan AI menyala:

```bash
cd backend
npm run prediksi:harian
```

Tanpa layanan AI, aplikasi tetap bisa dipakai, tetapi asisten dan prediksi tunggakan tidak aktif.

## Isi repo

```
gadai-ksp-cempaka/
├── frontend/      # Website React + Vite + Tailwind      → Full-Stack (Daniel, Hafizh, Atfal)
├── backend/       # REST API Node.js + Express + Prisma   → Full-Stack (Daniel, Hafizh, Atfal)
├── ai-service/    # FastAPI: asisten virtual, prediksi    → Gen AI (Danillah) + DS (Patrich)
├── dashboard/     # Notebook analisis data + CSV seeder   → Data Science (Dennis, Patrich)
├── docs/          # Kontrak API (openapi.yaml)
├── .github/       # Template PR/issue dan pengecekan otomatis
└── CONTRIBUTING.md
```

Setiap folder punya README sendiri berisi cara setup dan menjalankannya.

## Arsitektur

```
Browser (HP / laptop)
   │  HTTPS + JSON, token JWT (Axios)
   ▼
frontend/  (Vercel)
   │
   ▼
backend/   (Railway)  ──Prisma──▶  SQL Server (MonsterASP.NET)
   │  HTTPS + X-API-Key, batas waktu diatur lewat AI_SERVICE_TIMEOUT_MS
   ▼
ai-service/ (Railway)  ──▶  Gemini API
```

Dasbor analitik Pemilik adalah halaman di `frontend/` yang mengambil angka dari `backend/`, jadi datanya selalu terbaru. Rumusnya mengikuti notebook di `dashboard/notebooks/`.

Aturan arsitektur:

1. Browser tidak pernah memanggil layanan AI, Gemini, atau basis data secara langsung.
2. Semua perhitungan uang dan status dilakukan di `backend/`.
3. Kunci API hanya ada di variabel lingkungan server.
4. Berkas KTP dan barang tidak pernah disimpan di folder publik.

## Teknologi

| Bagian | Teknologi |
|---|---|
| Front-end | React 18, Vite, Tailwind CSS, shadcn/ui, React Router, Axios, React Hook Form, Recharts |
| Back-end | Node.js 20, Express, Joi, Prisma, JWT, bcrypt, Multer, helmet |
| Basis data | Microsoft SQL Server (online di MonsterASP.NET) |
| Layanan AI | Python, FastAPI, scikit-learn, LightGBM, FAISS, Gemini API |
| Analisis data | Python, Jupyter Notebook, pandas, matplotlib, seaborn |

## Deploy

Semua layanan mengambil kode dari repo ini, dibedakan lewat **Root Directory**:

| Layanan | Platform | Root Directory | Tautan |
|---|---|---|---|
| Front-end | Vercel | `frontend` | https://gadai-ksp-cempaka.vercel.app |
| Back-end | Railway | `backend` | https://gadai-ksp-cempaka-production.up.railway.app/api/v1/health |
| Layanan AI | Railway | `ai-service` | https://ai-service-production-c1f2720f.up.railway.app/health |

Basis data online memakai Microsoft SQL Server di MonsterASP.NET. Bila ada migrasi baru, jalankan `npx prisma migrate deploy` pada basis data produksi.

## Cara berkontribusi

Baca [CONTRIBUTING.md](CONTRIBUTING.md) sebelum mulai. Ringkasnya:

- Jangan push langsung ke `main`. Semua perubahan lewat pull request.
- Satu tugas = satu branch, contoh `fitur/review-pengajuan`.
- Setiap PR di-review minimal 1 teman.
- Jangan commit `.env`, password, kunci API, KTP, atau data anggota asli.

## Data dan privasi

Repo ini tidak berisi data pribadi asli. Data historis koperasi di `dashboard/data/` adalah data asli KSP Cempaka yang telah disesuaikan untuk menjaga kerahasiaan anggota dan keuangan koperasi, dan di basis data berlabel `sumber_data = 'historis'` (lihat [kamus data](dashboard/data/kamus_data.md#asal-data-sumber_data)). KTP, dokumen, dan akun yang dipakai untuk demo adalah contoh fiktif berlabel **CONTOH**.
