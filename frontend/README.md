# Front-end (folder `frontend/`)

Website responsif **Platform Pencatatan dan Pemantauan Transaksi Gadai** KSP Cempaka Charta Sejahtera.
Bagian dari Capstone Asah 2026, tim **UPN Terbang (A26-CS115)**.

Satu website untuk tiga peran:

| Peran                | Alamat      | Penanggung jawab |
| -------------------- | ----------- | ---------------- |
| Pengurus             | `/pengurus` | Daniel           |
| Anggota              | `/anggota`  | Hafizh           |
| Pemilik (hanya baca) | `/pemilik`  | Atfal            |

## Halaman

| Peran    | Halaman                                                                                                                                                   |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Publik   | halaman depan (`/`), masuk (`/masuk`), daftar anggota (`/daftar`)                                                                                         |
| Anggota  | Beranda, Cek barang dan estimasi, Ajukan Gadai, Pengajuan Saya, Gadai Saya, bayar dan tebus lewat transfer, Notifikasi, Asisten, Profil                   |
| Pengurus | Beranda, Pendaftaran, Pengajuan Masuk, Pembayaran & Tebus, Pemantauan, Anggota, Pesan Anggota, Riwayat asisten, Master Data, Parameter Gadai, Rekap, Akun |
| Pemilik  | Beranda, Analitik Usaha, Transaksi, Anggota, What-if Simulator, Ketentuan, Rekap, Akun                                                                    |

## Teknologi

| Bagian                 | Pustaka                                                      |
| ---------------------- | ------------------------------------------------------------ |
| Kerangka               | React 18 + Vite                                              |
| Tampilan               | Tailwind CSS v4 + komponen gaya shadcn/ui, ikon lucide-react |
| Navigasi               | React Router                                                 |
| Komunikasi ke back-end | Axios (`src/api/axios.js`)                                   |
| Formulir               | React Hook Form                                              |
| Grafik                 | Recharts                                                     |
| Deploy                 | Vercel                                                       |

Front-end **hanya** berkomunikasi dengan [`backend/`](../backend). Front-end tidak boleh memanggil layanan AI, Gemini, atau basis data secara langsung.

## Struktur folder

```
src/
├── main.jsx             # titik masuk aplikasi
├── api/                 # pemanggil API per bagian, semuanya lewat axios.js
│   └── axios.js         # baseURL, sisipan token, pesan galat yang ramah
├── assets/              # logo dan gambar
├── components/
│   ├── ui/              # Button, Input, Label, Card, Alert, Modal, Select (gaya shadcn/ui)
│   └── layout/          # logo, navbar ponsel, chip profil
├── features/
│   ├── landing/         # halaman depan dan onboarding
│   ├── auth/            # login dan sesi (AuthContext)
│   ├── anggota/         # halaman Anggota   → Hafizh
│   ├── pengurus/        # halaman Pengurus  → Daniel
│   └── pemilik/         # halaman Pemilik   → Atfal
├── routes/              # daftar rute + pembatas halaman per peran
├── lib/
│   ├── format.js        # formatRupiah, formatTanggal (WIB)
│   ├── foto.js          # mengecilkan foto sebelum diunggah
│   ├── kantor.js        # alamat, jam, dan telepon kantor koperasi
│   ├── session.js       # simpan/hapus sesi login
│   └── utils.js         # cn() untuk menggabungkan class
└── styles/index.css     # warna dan font dari design system Figma
```

## Persiapan

Yang dibutuhkan: Git, dan Node.js 20.19 ke atas (20.x) atau 22.12 ke atas.

```bash
git clone https://github.com/Capstone-A26-CS115-KSP-Cempaka/gadai-ksp-cempaka.git
cd gadai-ksp-cempaka/frontend
npm install
cp .env.example .env      # Windows: copy .env.example .env
```

Isi `VITE_API_URL` di `.env` dengan alamat back-end, misalnya `http://localhost:3000/api/v1`. Back-end harus menyala lebih dulu, lihat [backend/README.md](../backend/README.md).

## Menjalankan

```bash
npm run dev        # buka http://localhost:5173
npm run build      # membuat versi produksi di folder dist/
npm run preview    # mencoba hasil build
```

| Perintah               | Fungsi                               |
| ---------------------- | ------------------------------------ |
| `npm run lint`         | mengecek kode                        |
| `npm test`             | menjalankan tes                      |
| `npm run format`       | merapikan format kode                |
| `npm run format:check` | mengecek format kode (dijalankan CI) |

## Menambah halaman baru

1. Buat komponen halaman di folder peranmu, misalnya `src/features/pengurus/ReviewPengajuanPage.jsx`.
2. Panggil API lewat file di `src/api/` dengan `api` dari `src/api/axios.js`. Jangan buat instance Axios baru.
3. Daftarkan halaman di `src/features/<peran>/routes.jsx`, pada `children` dan `menu`.
4. Pakai komponen dari `src/components/ui/` dan format uang/tanggal dari `src/lib/format.js`.

Aturan tampilan:

- Setiap aksi wajib menampilkan keadaan **sedang diproses** (tombol `loading`), **berhasil**, dan **gagal** (`<Alert>`).
- Halaman harus nyaman dipakai di lebar 360 px, dengan target sentuh minimal 44 px.
- Jangan tampilkan menu atau halaman "segera hadir". Tambahkan menu hanya bila fiturnya sudah berfungsi.
- Pemilik hanya bisa melihat data. Jangan beri tombol ubah di halaman Pemilik.

## Menambah komponen shadcn/ui

`components.json` sudah disiapkan, jadi komponen bisa ditambah dengan:

```bash
npx shadcn@latest add dialog
```

## Deploy (Vercel)

1. Import repo `gadai-ksp-cempaka` di Vercel, lalu set **Root Directory** = `frontend`.
2. Isi Environment Variable `VITE_API_URL` dengan alamat back-end di Railway, diakhiri `/api/v1`. Setelah mengubahnya, deploy ulang.
3. `vercel.json` sudah mengarahkan semua alamat ke `index.html`, supaya refresh halaman tidak error.

## Kontribusi

Baca [CONTRIBUTING.md](../CONTRIBUTING.md): aturan branch, pesan commit, dan pull request.

## Tautan

- Website: https://gadai-ksp-cempaka.vercel.app
- Back-end: [`backend/`](../backend)
