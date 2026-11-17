# Cara Berkontribusi

Aturan singkat agar enam orang bisa bekerja di repo yang sama tanpa saling menimpa.

## 0. Satu repo, empat folder
| Folder | Dikerjakan oleh |
|---|---|
| `frontend/`, `backend/` | Full-Stack (Daniel, Hafizh, Atfal) |
| `ai-service/` | Gen AI (Danillah) + Data Science (Patrich) |
| `dashboard/` | Data Science (Dennis, Patrich) |
| `docs/openapi.yaml` | Bersama, ubah hanya lewat PR yang di-review tim terkait |

Kerjakan hanya di folder tim-mu. Bila perlu mengubah folder tim lain, beri tahu mereka dan minta mereka me-review PR-nya.

## 1. Jangan push langsung ke `main`
`main` selalu berisi kode yang sudah dicek dan bisa jalan. Semua perubahan lewat **pull request (PR)**.

## 2. Satu tugas = satu branch
```bash
git checkout main
git pull
git checkout -b fitur/review-pengajuan
```
Pola nama branch:
| Awalan | Untuk | Contoh |
|---|---|---|
| `fitur/` | fitur baru | `fitur/login` |
| `perbaikan/` | memperbaiki bug | `perbaikan/hitung-bunga` |
| `dokumen/` | README, panduan | `dokumen/readme-setup` |
| `rapikan/` | merapikan kode tanpa ubah perilaku | `rapikan/folder-pengajuan` |

## 3. Pesan commit yang jelas
Format: `jenis(folder): apa yang dilakukan`
```
fitur(backend): tambah endpoint review pengajuan
fitur(frontend): halaman daftar pengajuan untuk pengurus
perbaikan(backend): bunga dihitung dari pinjaman disetujui
dokumen(dashboard): tambah cara menjalankan dasbor
```

## 4. Buka PR dan minta review
1. `git push -u origin nama-branch`
2. Buka GitHub → **Compare & pull request** → isi template.
3. Minta **minimal 1 teman** me-review. Penulis PR tidak menggabungkan PR-nya sendiri sebelum disetujui.
4. GitHub Actions harus hijau (lint, tes, dan build untuk folder yang berubah).
5. Setelah digabung, hapus branch-nya.

## 5. Selalu mulai dari `main` terbaru
Sebelum mulai kerja setiap hari: `git checkout main && git pull`.
Bila branch-mu tertinggal: `git checkout nama-branch && git merge main`.

## 6. Data dan rahasia
- Jangan commit `.env`, password, kunci API, atau token. Pakai `.env.example` sebagai contoh.
- Jangan commit KTP, foto, atau data anggota asli. Pakai data contoh berlabel **CONTOH**.
- Bila tidak sengaja ter-commit, segera beri tahu tim dan ganti kunci yang bocor.

## 7. Label issue
`pengurus`, `anggota`, `pemilik` (peran), `bug`, `fitur`, `prioritas-tinggi`.
