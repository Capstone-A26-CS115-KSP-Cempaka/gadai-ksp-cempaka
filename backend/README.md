# Back-end (folder `backend/`)

REST API untuk **Platform Pencatatan dan Pemantauan Transaksi Gadai** KSP Cempaka Charta Sejahtera.
Bagian dari Capstone Asah 2026, tim **UPN Terbang (A26-CS115)**.

Back-end ini melayani tiga peran:

- **Pengurus**: verifikasi anggota, review pengajuan, peninjauan barang, pembayaran, dan penebusan.
- **Anggota**: daftar, ajukan gadai online, dan pantau gadai miliknya.
- **Pemilik**: melihat ringkasan dan laporan saja (hanya baca).

## Teknologi

| Bagian          | Pustaka                                                                 |
| --------------- | ----------------------------------------------------------------------- |
| Server          | Node.js 20 + Express                                                    |
| Validasi        | Joi                                                                     |
| Basis data      | Microsoft SQL Server (Azure SQL) melalui Prisma                         |
| Keamanan        | JWT, bcrypt, helmet, cors, express-rate-limit, enkripsi KTP AES-256-GCM |
| Unggah berkas   | Multer (memori, maks. 2 MB)                                             |
| Dokumentasi API | Swagger UI (`../docs/openapi.yaml`)                                        |
| Pengujian       | Vitest + Supertest                                                      |
| Deploy          | Render (Web Service, free)                                              |

## Arsitektur

```
Browser → frontend/ (React, Vercel)
            │  Axios + JWT, HTTPS JSON
            ▼
        backend/ (Express, Render) ──Prisma──▶ Azure SQL
            │  HTTPS + X-API-Key (batas waktu 8 detik)
            ▼
        ai-service/ (FastAPI): asisten virtual, sentimen, prediksi
```

Aturan:

1. Browser tidak pernah memanggil layanan AI, Gemini, atau basis data secara langsung.
2. Seluruh perhitungan uang dan status dilakukan di back-end.
3. Kunci API hanya disimpan di variabel lingkungan server.
4. Berkas KTP dan barang tidak pernah disimpan di folder publik.

## Struktur folder

```
src/
├── app.js               # susunan Express: keamanan, CORS, rute, galat
├── server.js            # menyalakan server
├── config/env.js        # membaca dan mengecek .env
├── lib/
│   ├── prisma.js        # koneksi basis data
│   └── aiClient.js      # pemanggil ai-service/
├── middlewares/
│   ├── auth.js          # requireAuth, requireRole('pengurus', ...)
│   ├── validate.js      # validasi Joi
│   ├── upload.js        # unggah berkas
│   └── errorHandler.js  # format galat seragam
├── modules/             # satu folder per bagian API
│   ├── health/          # CONTOH lengkap: routes → controller → service
│   ├── auth/  pendaftaran/  anggota/  katalog/  pengajuan/
│   ├── transaksi/  bukti-bayar/  rekening-koperasi/
│   └── pemantauan/  notifikasi/  asisten/  ringkasan/
├── routes/v1/index.js   # semua modul dipasang di /api/v1
└── utils/               # AppError, enkripsi KTP, hash NIK
prisma/schema.prisma     # skema basis data
../docs/openapi.yaml     # kontrak API (DRAF, di folder docs/ akar repo)
tests/                   # tes otomatis
```

Setiap file `*.routes.js` sudah berisi daftar endpoint dari draf kontrak API dan nama penanggung jawabnya.

## Persiapan

Yang dibutuhkan:

- Node.js 20 atau lebih baru ([nodejs.org](https://nodejs.org))
- Git
- Basis data SQL Server: Azure SQL milik tim, atau SQL Server lokal lewat Docker:
  ```bash
  docker run -e "ACCEPT_EULA=Y" -e "MSSQL_SA_PASSWORD=IsiPasswordKuat123!" -p 1433:1433 -d mcr.microsoft.com/mssql/server:2022-latest
  ```

Langkah setup:

```bash
git clone https://github.com/Capstone-A26-CS115-KSP-Cempaka/gadai-ksp-cempaka.git
cd gadai-ksp-cempaka/backend
npm install
cp .env.example .env      # Windows: copy .env.example .env
```

Isi `.env` sesuai petunjuk di dalamnya. Nilai rahasia diminta ke tim, **jangan dibagikan di grup chat atau di-commit**.

## Menjalankan

```bash
npm run dev          # mode pengembangan, restart otomatis saat file berubah
npm start            # mode produksi
```

- Cek server: http://localhost:3000/api/v1/health
- Dokumentasi API: http://localhost:3000/api/docs

## Perintah lain

| Perintah                 | Fungsi                                                          |
| ------------------------ | --------------------------------------------------------------- |
| `npm test`               | menjalankan tes                                                 |
| `npm run lint`           | mengecek kode                                                   |
| `npm run format`         | merapikan format kode                                           |
| `npm run prisma:migrate` | membuat atau memperbarui tabel setelah mengubah `schema.prisma` |

## Variabel lingkungan

| Nama                                   | Wajib | Keterangan                             |
| -------------------------------------- | ----- | -------------------------------------- |
| `DATABASE_URL`                         | ya    | koneksi SQL Server                     |
| `JWT_SECRET`                           | ya    | minimal 32 karakter acak               |
| `JWT_EXPIRES_IN`                       | tidak | masa berlaku token, bawaan `8h`        |
| `CORS_ORIGIN`                          | tidak | alamat front-end, pisahkan dengan koma |
| `KTP_ENCRYPTION_KEY`                   | ya    | 64 karakter hex                        |
| `AI_SERVICE_URL`, `AI_SERVICE_API_KEY` | tidak | alamat dan kunci layanan ai-service/      |

## Format galat

Semua galat dikembalikan dalam bentuk yang sama, supaya front-end mudah menampilkannya:

```json
{
  "error": {
    "code": "VALIDASI_GAGAL",
    "message": "Data yang dikirim belum sesuai.",
    "details": [{ "field": "nik", "message": "..." }]
  }
}
```

## Membuat endpoint baru

1. Buka folder modulnya, misalnya `src/modules/pengajuan/`.
2. Buat `pengajuan.validation.js` (skema Joi), `pengajuan.service.js` (logika + Prisma), dan `pengajuan.controller.js`.
3. Daftarkan alamatnya di `pengajuan.routes.js` dengan `requireAuth`, `requireRole`, dan `validate`.
4. Tambahkan tes di `tests/`, lalu perbarui `../docs/openapi.yaml`.

Contoh paling sederhana ada di `src/modules/health/`.

## Kontribusi

Baca [CONTRIBUTING.md](../CONTRIBUTING.md): aturan branch, pesan commit, dan pull request.

## Tautan

- Deploy: _(diisi setelah online di Render; set **Root Directory** = `backend`)_
- Front-end: [`frontend/`](../frontend)
- Layanan AI: [`ai-service/`](../ai-service)

## Data

Repo ini tidak berisi data pribadi asli. KTP dan dokumen yang dipakai saat demo adalah contoh fiktif berlabel **CONTOH**.
