# Platform Pencatatan dan Pemantauan Transaksi Gadai · KSP Cempaka

Platform pencatatan dan pemantauan transaksi gadai yang terpusat untuk **KSP Cempaka Charta Sejahtera**, agar pelayanan koperasi lebih cepat, akurat, dan transparan.
Capstone Asah 2026, tim **UPN Terbang (A26-CS115)**.

## Fitur utama

| Peran | Yang bisa dilakukan |
|---|---|
| **Anggota** | Daftar dengan unggah KTP, ajukan gadai online, pantau gadai dan tagihan, bertanya ke asisten virtual |
| **Pengurus** | Verifikasi anggota, review pengajuan, peninjauan barang, catat pembayaran dan penebusan, pantau risiko |
| **Pemilik** | Melihat ringkasan, laporan, dan dasbor analitik (hanya baca) |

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
backend/   (Render)  ──Prisma──▶  Azure SQL Database
   │  HTTPS + X-API-Key, batas waktu 8 detik
   ▼
ai-service/ (Hugging Face Spaces)  ──▶  Gemini API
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
| Basis data | Microsoft SQL Server (Azure SQL Database) |
| Layanan AI | Python, FastAPI, scikit-learn, sentence-transformers, ChromaDB/FAISS, Gemini API |
| Analisis data | Python, Jupyter Notebook, pandas, matplotlib, seaborn |

## Mulai cepat

```bash
git clone https://github.com/Capstone-A26-CS115-KSP-Cempaka/gadai-ksp-cempaka.git
cd gadai-ksp-cempaka
```

Jalankan back-end lebih dulu (terminal 1):

```bash
cd backend
npm install
cp .env.example .env      # isi nilainya, lihat backend/README.md
npm run dev               # http://localhost:3000/api/v1/health
```

Lalu front-end (terminal 2):

```bash
cd frontend
npm install
cp .env.example .env      # VITE_API_URL=http://localhost:3000/api/v1
npm run dev               # http://localhost:5173
```

Di Windows, ganti `cp` dengan `copy`.

Setup `ai-service/` dijelaskan di README folder tersebut. Folder `dashboard/` hanya berisi notebook analisis data, jadi tidak perlu dijalankan untuk memakai aplikasi.

## Deploy

Semua layanan mengambil kode dari repo ini, dibedakan lewat **Root Directory**:

| Layanan | Platform | Root Directory |
|---|---|---|
| Front-end | Vercel | `frontend` |
| Back-end | Render (Web Service) | `backend` |
| Layanan AI | Hugging Face Spaces / Render | `ai-service` |

Tautan deploy: _(diisi setelah online)_

## Cara berkontribusi

Baca [CONTRIBUTING.md](CONTRIBUTING.md) sebelum mulai. Ringkasnya:

- Jangan push langsung ke `main`. Semua perubahan lewat pull request.
- Satu tugas = satu branch, contoh `fitur/review-pengajuan`.
- Setiap PR di-review minimal 1 teman.
- Jangan commit `.env`, password, kunci API, KTP, atau data anggota asli.

## Data dan privasi

Repo ini tidak berisi data pribadi asli. Data historis koperasi di `dashboard/data/` adalah data asli KSP Cempaka yang telah disesuaikan untuk menjaga kerahasiaan anggota dan keuangan koperasi, dan di basis data berlabel `sumber_data = 'historis'` (lihat [kamus data](dashboard/data/kamus_data.md#asal-data-sumber_data)). KTP, dokumen, dan akun yang dipakai untuk demo adalah contoh fiktif berlabel **CONTOH**.
