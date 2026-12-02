# Dokumen bersama

| File | Isi |
|---|---|
| `openapi.yaml` | Kontrak API (DRAF). Ditampilkan oleh back-end di `/api/docs`. Ubah lewat PR yang di-review perwakilan tim terkait. |

Dokumen kebutuhan, PRD, Project Plan, dan IA disimpan di folder Google Drive/ClickUp tim, bukan di repo ini. Versi yang berlaku: **v2.3 (18 November 2026)**; skema basis data mengikuti ERD v2.3 (PRD v2.3 Bagian 10).

## Di luar lingkup

| Fitur | Keputusan | Keterangan |
|---|---|---|
| FR-06 Gadai langsung di kantor (Pengurus) | Di luar lingkup sejak 2 Desember 2026 | Semua gadai lewat pengajuan online anggota, lalu peninjauan barang di kantor (FR-35, FR-36). Halaman Gadai Langsung, `POST /transaksi`, dan pencarian `GET /anggota?kode=` sudah dihapus. Transaksi gadai langsung lama tetap bisa dikoreksi (FR-12). |
