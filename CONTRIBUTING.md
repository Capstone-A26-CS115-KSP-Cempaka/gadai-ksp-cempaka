# Aturan Kerja GitHub Tim UPN Terbang

Berlaku untuk repo ini. Semua tim bekerja di **satu repo**, dibagi per folder. Tujuannya supaya 6 orang bisa bekerja bersamaan tanpa saling menimpa kode.

## 1. Persiapan (sekali saja)

```bash
git config --global user.name "Nama Kamu"
git config --global user.email "email-yang-dipakai-di-github"
git clone https://github.com/Capstone-A26-CS115-KSP-Cempaka/gadai-ksp-cempaka.git
cd gadai-ksp-cempaka
```

Lalu ikuti README di folder tim-mu (`frontend/`, `backend/`, `ai-service/`, atau `dashboard/`).

| Folder | Tim |
|---|---|
| `frontend/`, `backend/` | Full-Stack (Daniel, Hafizh, Atfal) |
| `ai-service/` | Gen AI (Danillah) + Data Science (Patrich) |
| `dashboard/` | Data Science (Dennis, Patrich) |
| `docs/openapi.yaml` | Bersama |

Kerjakan hanya di folder tim-mu. Perlu mengubah folder tim lain? Beri tahu mereka dan minta mereka me-review PR-nya.

## 2. Alur kerja harian

```bash
# 1) Mulai dari main terbaru
git checkout main
git pull

# 2) Buat branch untuk tugasmu
git checkout -b fitur/review-pengajuan

# 3) Kerjakan, lalu simpan berkala
git add .
git commit -m "fitur(frontend): tambah tombol terima dan tolak pengajuan"

# 4) Kirim ke GitHub
git push -u origin fitur/review-pengajuan
```

5) Buka repo di GitHub → **Compare & pull request** → isi template → pilih reviewer.
6) Setelah disetujui dan pengecekan otomatis hijau → **Merge** → hapus branch.

## 3. Aturan branch

- `main` = kode yang sudah dicek dan bisa jalan. **Dilarang push langsung ke `main`.**
- Satu branch untuk **satu tugas**, bukan untuk satu orang. Hapus setelah digabung.
- Kamu membuat branch sendiri. Tidak perlu menunggu disiapkan.

| Awalan | Untuk | Contoh |
|---|---|---|
| `fitur/` | fitur baru | `fitur/pendaftaran-ktp` |
| `perbaikan/` | memperbaiki bug | `perbaikan/hitung-bunga` |
| `dokumen/` | README, panduan | `dokumen/cara-setup` |
| `rapikan/` | merapikan kode | `rapikan/folder-katalog` |

Nama branch: huruf kecil, pakai tanda hubung, sesuai nama tugas di ClickUp.

## 4. Aturan commit

Format: `jenis(folder): apa yang dilakukan` (bahasa Indonesia, singkat, jelas).

```
fitur(backend): tambah endpoint review pengajuan
perbaikan(backend): bunga dihitung dari pinjaman disetujui
dokumen(dashboard): tambah cara menjalankan dasbor
```

- Commit kecil dan sering lebih baik daripada satu commit raksasa.
- Hindari pesan seperti `update`, `fix`, `asdf`.

## 5. Aturan pull request (PR)

- PR kecil dan fokus pada satu tugas, supaya cepat di-review.
- Isi template: apa yang diubah, tugas ClickUp terkait, cara menguji.
- Wajib **minimal 1 approval** dari teman. **Jangan merge PR sendiri** sebelum disetujui.
- Pengecekan otomatis (GitHub Actions) harus **hijau**. Hanya folder yang berubah yang dicek. Bila merah, perbaiki dulu.
- Merge memakai **Squash and merge** (sudah diatur, satu-satunya pilihan). Branch otomatis terhapus setelah digabung.

## 6. Aturan review

- Review PR teman **paling lambat di hari yang sama**. Jangan biarkan menunggu.
- Cek: fitur berjalan, tidak ada data rahasia, sesuai kontrak API dan desain Figma.
- Tulis komentar yang membantu, misalnya "nama field-nya `status_akun`, bukan `statusAkun` ya".
- Pilih **Approve** bila sudah oke, atau **Request changes** bila perlu diperbaiki.

| Folder | Reviewer utama |
|---|---|
| `frontend/`, `backend/` | sesama tim Full-Stack (Daniel, Hafizh, Atfal) |
| `ai-service/` | Danillah ↔ Patrich |
| `dashboard/` | Dennis ↔ Patrich |

PR yang menyentuh **kontrak API** wajib di-review oleh perwakilan dua tim yang terhubung.

## 7. Bila terjadi konflik

Konflik muncul bila dua orang mengubah baris yang sama.

```bash
git checkout main
git pull
git checkout fitur/nama-branchmu
git merge main
# buka file yang ditandai konflik, pilih kode yang benar, hapus tanda <<<<<<< ======= >>>>>>>
git add .
git commit -m "rapikan: selesaikan konflik dengan main"
git push
```

Ragu memilih? **Tanya pemilik kode yang lain** sebelum menghapus pekerjaannya.

## 8. Larangan keras

- ❌ Push langsung ke `main`.
- ❌ `git push --force` ke branch milik orang lain atau ke `main`.
- ❌ Commit `.env`, password, kunci API (Gemini, Azure, dan lain-lain), token.
- ❌ Commit KTP, foto, atau data anggota/transaksi asli koperasi. Pakai data contoh berlabel **CONTOH**.
- ❌ Commit `node_modules/`, `venv/`, atau berkas besar (model > 50 MB, dataset mentah).
- ❌ Mengubah kode modul milik orang lain tanpa memberi tahu.

**Bila rahasia tidak sengaja ter-commit:** segera beri tahu tim di grup, **ganti kunci/password tersebut**, lalu minta bantuan untuk membersihkan riwayat. Menghapus file saja tidak cukup.

## 9. Issue dan label

- Tugas dan jadwal: **ClickUp**.
- Bug dan pekerjaan teknis: **GitHub Issue** memakai template yang tersedia.
- Label peran: `pengurus`, `anggota`, `pemilik`. Label folder: `frontend`, `backend`, `ai-service`, `dashboard`. Label lain: `bug`, `fitur`, `prioritas-tinggi`.
- Tulis `Closes #12` di deskripsi PR agar issue tertutup otomatis saat PR digabung.

## 10. Kebiasaan tim

- Pagi: `git pull` dari `main` sebelum mulai.
- Kabari di grup: kemarin mengerjakan apa, hari ini apa, terkendala apa.
- Push pekerjaan setiap hari, walau belum selesai (buka PR sebagai **Draft**).
- Macet lebih dari 1 jam? **Tanya di grup**, jangan dipendam.

---
Pertanyaan tentang aturan ini: hubungi Daniel (pengelola repositori).
