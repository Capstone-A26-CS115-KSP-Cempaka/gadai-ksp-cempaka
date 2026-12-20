# Back-end (folder `backend/`)

REST API untuk **Platform Pencatatan dan Pemantauan Transaksi Gadai** KSP Cempaka Charta Sejahtera.
Bagian dari Capstone Asah 2026, tim **UPN Terbang (A26-CS115)**.

Back-end ini melayani tiga peran:

- **Pengurus**: verifikasi anggota, review pengajuan, peninjauan barang, pembayaran dan penebusan, verifikasi bukti transfer, pemantauan tunggakan dan lelang, pesan anggota, master data, dan parameter gadai.
- **Anggota**: daftar, ajukan gadai online, pantau gadai miliknya, kirim bukti transfer, dan bertanya ke asisten.
- **Pemilik**: melihat ringkasan, transaksi, rekap, dan analitik usaha (hanya baca).

## Teknologi

| Bagian          | Pustaka                                                                 |
| --------------- | ----------------------------------------------------------------------- |
| Server          | Node.js 20 + Express                                                    |
| Validasi        | Joi                                                                     |
| Basis data      | Microsoft SQL Server melalui Prisma                                     |
| Keamanan        | JWT, bcrypt, helmet, cors, express-rate-limit, enkripsi KTP AES-256-GCM |
| Unggah berkas   | Multer (memori, maks. 2 MB)                                             |
| Dokumentasi API | Swagger UI (`../docs/openapi.yaml`)                                     |
| Pengujian       | Vitest + Supertest                                                      |
| Deploy          | Railway, basis data di MonsterASP.NET                                   |

## Arsitektur

```
Browser → frontend/ (React, Vercel)
            │  Axios + JWT, HTTPS JSON
            ▼
        backend/ (Express, Railway) ──Prisma──▶ SQL Server (MonsterASP.NET)
            │  HTTPS + X-API-Key (batas waktu AI_SERVICE_TIMEOUT_MS)
            ▼
        ai-service/ (FastAPI, Railway): asisten virtual, prediksi tunggakan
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
├── server.js            # menyalakan server dan jadwal prediksi harian
├── config/env.js        # membaca dan mengecek .env
├── lib/
│   ├── prisma.js        # koneksi basis data
│   └── aiClient.js      # pemanggil ai-service/
├── middlewares/
│   ├── auth.js          # requireAuth, requireRole('pengurus', ...)
│   ├── validate.js      # validasi Joi
│   ├── upload.js        # unggah berkas
│   ├── idempoten.js     # mencegah aksi uang tercatat ganda
│   └── errorHandler.js  # format galat seragam
├── modules/             # satu folder per bagian API, lihat tabel di bawah
├── routes/v1/index.js   # semua modul dipasang di /api/v1
└── utils/               # rumus gadai, enkripsi, nomor dokumen, cek jenis berkas
prisma/
├── schema.prisma        # skema basis data
├── migrations/          # riwayat perubahan tabel
└── seed*.js             # data awal, historis, dan sintetis
scripts/                 # prediksi harian manual
docs/openapi.yaml        # salinan ../docs/openapi.yaml untuk server online
tests/                   # tes otomatis
```

Modul di `src/modules/`:

| Modul                                 | Isi                                                                  |
| ------------------------------------- | -------------------------------------------------------------------- |
| `health`                              | cek server, contoh modul paling sederhana                            |
| `auth`                                | login, profil sendiri, ubah kata sandi, lihat NIK dengan PIN         |
| `pendaftaran`, `anggota`              | pendaftaran, verifikasi, dan profil anggota                          |
| `katalog`, `master-data`, `parameter` | katalog barang dan estimasi, pengelolaannya, dan aturan gadai        |
| `pengajuan`                           | pengajuan online, peninjauan, sampai menjadi transaksi               |
| `transaksi`, `kuitansi`               | gadai, pembayaran bunga, tebus, lelang, dan kuitansi                 |
| `bukti-bayar`, `rekening-koperasi`    | bukti transfer anggota dan rekening tujuan                           |
| `pemantauan`, `prediksi`              | jatuh tempo, batas lelang, dan prediksi tunggakan harian (00.30 WIB) |
| `asisten`, `eskalasi`                 | asisten virtual dan pesan yang diteruskan ke Pengurus                |
| `notifikasi`                          | notifikasi anggota                                                   |
| `ringkasan`, `analitik`               | beranda, rekap CSV, dan analitik usaha                               |
| `berkas`, `jejak-audit`               | berkas privat dan catatan aktivitas                                  |

Daftar endpoint lengkap ada di Swagger (`/api/docs`).

## Persiapan

Yang dibutuhkan:

- Node.js 20.19 ke atas (20.x) atau 22.12 ke atas ([nodejs.org](https://nodejs.org))
- Git
- Basis data SQL Server, misalnya SQL Server lokal lewat Docker:
  ```bash
  docker run --name gadai-sql -e "ACCEPT_EULA=Y" -e "MSSQL_SA_PASSWORD=IsiPasswordKuat123!" -p 1433:1433 -d mcr.microsoft.com/mssql/server:2022-latest
  ```

Langkah setup:

```bash
git clone https://github.com/Capstone-A26-CS115-KSP-Cempaka/gadai-ksp-cempaka.git
cd gadai-ksp-cempaka/backend
npm install
cp .env.example .env      # Windows: copy .env.example .env
```

Isi `.env` sesuai petunjuk di dalamnya. Untuk lokal, semua nilai rahasia bisa dibuat sendiri. Nilai milik server online **jangan dibagikan di grup chat atau di-commit**.

Lalu buat tabel dan isi data awal:

```bash
npx prisma migrate deploy   # membuat tabel dari prisma/migrations
npm run db:seed             # katalog, parameter gadai, dan akun demo
```

Jalankan lagi `npx prisma migrate deploy` setiap kali `git pull` membawa migrasi baru.

## Menjalankan

```bash
npm run dev          # mode pengembangan, restart otomatis saat file berubah
npm start            # mode produksi
```

- Cek server: http://localhost:3000/api/v1/health
- Dokumentasi API: http://localhost:3000/api/docs

## Perintah lain

| Perintah                       | Fungsi                                                                 |
| ------------------------------ | ---------------------------------------------------------------------- |
| `npm test`                     | menjalankan tes                                                        |
| `npm run lint`                 | mengecek kode                                                          |
| `npm run format`               | merapikan format kode                                                  |
| `npx prisma migrate deploy`    | menerapkan migrasi yang sudah ada, tanpa menghapus data                |
| `npm run prisma:migrate`       | membuat migrasi baru setelah mengubah `schema.prisma` (hanya di lokal) |
| `npm run db:seed`              | mengisi katalog, parameter gadai, dan akun demo                        |
| `npm run db:seed:data-science` | mengisi data historis koperasi dari CSV data science                   |
| `npm run db:seed:sintetis`     | mengisi kekosongan 1 Nov–10 Des 2026 dengan data sintetis              |
| `npm run prediksi:harian`      | menghitung prediksi tunggakan sekarang juga (butuh ai-service)         |
| `npm run openapi:salin`        | memperbarui salinan kontrak API di `backend/docs/`                     |

### Seed data historis (data science)

Data historis koperasi (data asli yang telah disesuaikan untuk menjaga kerahasiaan, berlabel `sumber_data = 'historis'`) hasil notebook `dashboard/notebooks/explaratory-analysis.ipynb`
disimpan sebagai CSV di `dashboard/data/processed/` dan dimuat oleh `prisma/seed-data-science.js`:

```bash
npm run db:seed                # wajib lebih dulu: akun demo, parameter, jenis & merek
npm run db:seed:data-science   # memuat data historis (sekitar 10–20 detik)
```

Skrip langsung memuat data dan menampilkan jumlah baris serta lama setiap tahap. Opsi:
`-- --akun-anggota=0` untuk tidak membuat login anggota contoh (bawaan 5), dan `-- --ya` wajib saat
`NODE_ENV=production` sebagai pengaman.

- Isinya: model & tahun barang (152 model, 695 harga), 1.652 riwayat perubahan harga, 362 anggota,
  7.163 pengajuan, 6.395 transaksi, 21.744 pembayaran bunga, dan akun petugas `endang`, `wahyu`, `rina`.
- Kata sandi akun petugas dan 5 akun anggota historis dengan transaksi terbanyak (username = kode anggota,
  mis. `ag-0145`) sama dengan `SEED_DEMO_PASSWORD`.
- Hanya menambah yang belum ada, jadi aman dijalankan ulang. Di akhir, isi basis data dibandingkan dengan CSV.
- Folder CSV lain bisa dipakai lewat `SEED_DATA_DIR`.

### Seed data sintetis (pengisi kekosongan)

Data historis berhenti 31 Oktober 2026. Tanpa data sesudahnya, semua gadai terlihat menunggak dan grafik
bulan baru kosong. `prisma/seed-sintetis.js` meneruskan kegiatan tiap gadai dari riwayat anggotanya
sendiri sampai **10 Desember 2026** (bayar bunga, tebus, lelang, gadai baru, pengajuan
ditolak/dibatalkan). Hasilnya **100% sama kapan pun dijalankan**, jadi seluruh tim mendapat isi yang sama:

```bash
npm run db:seed:sintetis -- --uji   # simulasi + peta hasil saja, tanpa menulis
npm run db:seed:sintetis            # menulis (butuh basis data yang hanya berisi data historis)
npm run prediksi:harian             # hitung ulang label risiko
```

- Tanggal acuan tetap 11 Desember 2026 (`TANGGAL_ACUAN`) dengan benih 20261211, bukan tanggal
  menjalankan. Seeder menolak bila tanggal acuan belum tiba, jadi tidak ada tanggal masa depan.
- Bunga yang jatuh tempo 11–24 Desember dicatat sebagai bayar di muka (BR-03) pada 28 hari terakhir,
  supaya tampilan tetap wajar sampai sekitar **25 Desember 2026**. Sesudah itu gadai makin banyak
  terlihat menunggak karena tidak ada data baru (sekitar 33% pada 1 Januari, 72% pada 15 Januari).
- Hari bayar dan hari tebus mengikuti pola hari historis (Senin paling ramai, Minggu tutup). Peta hasil
  menampilkan rata-rata transaksi per hari buka (historis 6 bulan vs sintetis) untuk memeriksanya.
- Berlabel `sumber_data = 'sintetis'` (pengajuan & gadai baru) dan dicatat oleh akun `data_sintetis`
  (pembayaran, jejak audit tebus/lelang gadai historis). Akun ini tidak bisa dipakai masuk.
- Hasil diperiksa dulu: gadai bermasalah pada tanggal acuan 8–18% dan hari ke-14 ≤ 20%; bila tidak
  lolos, dicoba benih berikutnya (urutannya tetap, jadi hasilnya tetap sama untuk semua orang).
- Basis data berisi data lain setelah 31 Oktober (mis. catatan lewat aplikasi) tidak ditimpa: seeder
  berhenti. `-- --ulang` menghapus data sintetis lama beserta semua prediksi tunggakan, lalu mengisi
  lagi. Jalankan `npm run prediksi:harian` sesudahnya.
- Pilihan lain: `-- --peta=berkas.json` (simpan peta hasil). `-- --hari=N` dan `-- --benih=N` membuat
  hasil berbeda dari anggota tim lain, jadi hanya untuk percobaan.

### Skema v2 (baseline baru, 23 November 2026)

Riwayat migrasi lama diganti baseline baru (`20261123100000_init` + `20261123100001_aturan_tambahan`).
Basis data lokal/dev yang dibuat dari migrasi lama perlu di-reset **sekali** (semua isinya terhapus):

```bash
npx prisma migrate reset   # hapus isi DB lalu terapkan migrasi baseline
npm run db:seed
```

Perubahan utama: `VarianBarang` dihapus; baris tahun nonaktif (`NilaiAcuanModel.aktif = false`) berarti
tahun itu tidak diterima, ditambah `JenisBarang.batas_umur_tahun`; riwayat harga memakai rujukan
`merek_id` / `nilai_acuan_model_id`. Kolom status tetap teks, daftar nilainya dijaga CHECK constraint
(`prisma/lengkapi-migrasi.mjs`), karena SQL Server tidak mendukung enum. Kontrak API tidak berubah.

## Variabel lingkungan

| Nama                                   | Wajib      | Keterangan                                                                                                                                                                           |
| -------------------------------------- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `NODE_ENV`                             | tidak      | `development` (bawaan), `test`, atau `production`                                                                                                                                    |
| `PORT`                                 | tidak      | bawaan `3000`                                                                                                                                                                        |
| `DATABASE_URL`                         | ya         | koneksi SQL Server                                                                                                                                                                   |
| `JWT_SECRET`                           | ya         | minimal 32 karakter acak                                                                                                                                                             |
| `JWT_EXPIRES_IN`                       | tidak      | masa berlaku token, bawaan `8h`                                                                                                                                                      |
| `CORS_ORIGIN`                          | tidak      | alamat front-end, pisahkan dengan koma                                                                                                                                               |
| `KTP_ENCRYPTION_KEY`                   | ya         | 64 karakter hex                                                                                                                                                                      |
| `AI_SERVICE_URL`, `AI_SERVICE_API_KEY` | tidak      | alamat ai-service (mis. `http://localhost:8000`) dan kuncinya; kunci **harus sama** dengan `AI_SERVICE_API_KEY` di `ai-service/.env`. Kosong = asisten & prediksi tunggakan nonaktif |
| `AI_SERVICE_TIMEOUT_MS`                | tidak      | batas waktu panggilan ai-service, bawaan `8000`. Di produksi disarankan `20000` karena ai-service bisa tidur                                                                         |
| `SEED_DEMO_PASSWORD`                   | untuk seed | kata sandi akun demo, minimal 8 karakter                                                                                                                                             |
| `SEED_DATA_DIR`                        | tidak      | folder CSV data historis, bawaan `../dashboard/data/processed`                                                                                                                       |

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
5. Jalankan `npm run openapi:salin` dan commit kedua berkas. Server online hanya menerima folder `backend/`, jadi Swagger di sana membaca salinannya. Tes gagal bila keduanya berbeda.

Contoh paling sederhana ada di `src/modules/health/`.

## Deploy (Railway)

1. Hubungkan repo ini di Railway, lalu set **Root Directory** = `backend`.
2. Isi variabel lingkungan di atas. `CORS_ORIGIN` diisi alamat front-end online.
3. Perintah start: `npm start`. Migrasi **tidak** ikut dijalankan, jadi bila ada migrasi baru jalankan `npx prisma migrate deploy` pada basis data produksi.

## Kontribusi

Baca [CONTRIBUTING.md](../CONTRIBUTING.md): aturan branch, pesan commit, dan pull request.

## Tautan

- Server online: https://gadai-ksp-cempaka-production.up.railway.app/api/v1/health
- Dokumentasi API online: https://gadai-ksp-cempaka-production.up.railway.app/api/docs
- Front-end: [`frontend/`](../frontend)
- Layanan AI: [`ai-service/`](../ai-service)

## Data

Repo ini tidak berisi data pribadi asli. KTP dan dokumen yang dipakai saat demo adalah contoh fiktif berlabel **CONTOH**.
