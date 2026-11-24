# Kamus Data — Paket Data Asisten Virtual KSP Cempaka

Versi 1.1 · 23 November 2026 · Penanggung jawab: Dennis Ardiyansyah (Data Science) · Pengguna: Danillah Albarrona (Gen AI)

Struktur dokumen ini mengikuti kerangka *Datasheets for Datasets* (Gebru dkk., 2021) versi ringkas.

## 1. Isi paket

| File | Isi | Dipakai untuk |
|---|---|---|
| `ketentuan_gadai.md` | 13 bagian ketentuan dan panduan (K-01 s.d. K-13) | Basis pengetahuan RAG; cara memakainya ada di `README.md` |
| `faq_cadangan.csv` | 49 pasangan tanya-jawab yang merujuk ke bagian ketentuan, dengan label `intent` | Jawaban cadangan saat model generatif gagal; kunci jawaban pertanyaan uji |
| `korpus_intent.csv` | 450 kalimat berlabel intent (6 kelas, masing-masing 75) | Melatih dan menguji model intent |
| `pedoman_pelabelan.md` | Definisi topik dan aturan saat ragu | Menambah atau memeriksa kalimat |
| `src/kalimat_sumber.tsv` | Sumber kalimat sebelum QC | Diedit bila menambah kalimat |
| `src/qc_korpus_intent.ipynb` | Pengecekan dan pembangunan `korpus_intent.csv` | Dijalankan ulang setiap sumber berubah |

## 2. `korpus_intent.csv`

| Kolom | Tipe | Isi |
|---|---|---|
| `id` | teks | Kode unik kalimat, `Q0001` dst. |
| `teks` | teks | Kalimat pertanyaan apa adanya (belum di-preprocessing) |
| `intent` | kategori | Label intent (6 kelas): `ketentuan_gadai`, `jenis_barang`, `cara_tebus`, `status_transaksi`, `keluhan`, `di_luar_konteks`. Sama dengan CHECK constraint `CK_PercakapanAsisten_intent` di repo `gadai-ksp-cempaka`; diturunkan dari `topik` |
| `topik` | kategori | Label rinci (18 topik); sumber turunan `intent` (lihat pedoman pelabelan) |
| `ragam` | kategori | `baku`, `santai`, `singkat` (singkatan/salah ketik), `jawa` (campur bahasa Jawa) |
| `sumber` | kategori | `sintetis` (ditulis tim) atau `wa_pic` (chat WhatsApp asli yang disamarkan; belum ada di versi ini) |
| `diperiksa` | kategori | `sudah` bila kalimat sudah diperiksa manual (seluruh 450 kalimat versi 1.1); `belum` untuk kalimat baru yang belum diperiksa |
| `split` | kategori | `train` (360 kalimat) atau `test` (90 kalimat) |

Sebaran label:

| intent | train | test | Arah jawaban |
|---|---|---|---|
| ketentuan_gadai | 60 | 15 | RAG |
| jenis_barang | 60 | 15 | RAG |
| cara_tebus | 60 | 15 | RAG |
| status_transaksi | 60 | 15 | Data back-end milik anggota |
| keluhan | 60 | 15 | Diteruskan ke pengurus |
| di_luar_konteks | 60 | 15 | Ditolak dengan sopan |

Ragam bahasa: santai 176, baku 133, singkat 92, jawa 49.

## 3. Motivasi

Model intent adalah bagian Main Quest Gen AI. Model ini menentukan jalur jawaban asisten: RAG, data status milik anggota, penerusan keluhan ke pengurus, atau penolakan sopan. Korpus disiapkan Data Science karena tim Gen AI hanya satu orang dan pelabelan termasuk pekerjaan penyiapan data.

## 4. Cara pengumpulan

- Seluruh kalimat adalah **data sintetis**. Kalimat disusun Dennis Ardiyansyah dengan bantuan AI berdasarkan: (a) ketentuan gadai dari rapat tim 7–8 November 2026 dan Project Plan; (b) jenis pertanyaan anggota dari wawancara PIC 11 Oktober 2026 ("tagihan saya berapa", "jatuh tempo kapan", "pembayaran sudah masuk belum"); (c) fitur dan status pengajuan, transaksi, dan akun pada rancangan aplikasi tim (Project Plan); (d) ciri bahasa chat WhatsApp berbahasa Indonesia, yaitu ragam santai, singkatan, dan campur kode dengan bahasa daerah.
- Ragam campur Jawa dipilih karena anggota koperasi sebagian besar warga sekitar Mejayan dan Madiun.
- Tidak ada data pribadi asli. Nama dan nomor transaksi di dalam kalimat bersifat fiktif.

## 5. Pengolahan dan pelabelan

- Pelabelan dilakukan di tingkat `topik`; `intent` diturunkan otomatis. Seluruh kalimat sudah diperiksa manual.
- Pengecekan di notebook QC: teks kosong (0), duplikat persis setelah teks diseragamkan (0), duplikat hampir sama dengan TF-IDF karakter 2–4 dan cosine ≥ 0,90 (0 pasangan; kemiripan tertinggi yang tersisa 0,81).
- Pembagian 80/20 bertingkat berdasarkan `topik`, `random_state = 42`. Tidak ada kalimat yang sama di data latih dan uji; kemiripan tertinggi kalimat uji ke data latih 0,72 (rata-rata 0,42).
- Kolom `teks` tidak di-preprocessing. Huruf kecil, hapus tanda baca, normalisasi singkatan, dan sebagainya dikerjakan tim Gen AI.
- Pelabelan dilakukan oleh satu orang (Dennis Ardiyansyah) mengikuti `pedoman_pelabelan.md`; uji kesepakatan antarpelabel tidak dilakukan.

## 6. Penggunaan yang disarankan dan keterbatasan

- **Uji kewajaran (bukan evaluasi resmi):** TF-IDF karakter 2–4 + Logistic Regression memperoleh Macro-F1 0,75 pada data uji. Kesalahan terbanyak terjadi pada kalimat singkatan berat, campur Jawa, dan kalimat di perbatasan antara status dan keluhan. Evaluasi resmi tetap dilakukan tim Gen AI.
- **Karena seluruh data sintetis, skor pada data uji ini kemungkinan lebih tinggi daripada skor pada pertanyaan anggota sungguhan.** Bila chat WhatsApp asli sudah tersedia, kalimat tersebut sebaiknya dijadikan data uji tambahan dan dilaporkan terpisah.
- Keenam intent seimbang (masing-masing 75 kalimat, 16,7%), sehingga tidak diperlukan penanganan ketidakseimbangan kelas. Seimbangnya kelas dicapai dengan menambah kalimat sintetis (versi 1.1), bukan membuang data.
- Label `intent` mengikuti FR-28 pada dokumen kebutuhan sistem dan CHECK constraint di basis data aplikasi, dan diturunkan dari `topik` tanpa pelabelan ulang. Tiga topik prosedur tidak punya padanan langsung di FR-28, sehingga dikelompokkan sebagai berikut: `cara_bayar` → `cara_tebus` (sama-sama pembayaran atas gadai yang berjalan), `cara_ajukan` dan `cara_daftar` → `ketentuan_gadai`. Ketiganya tetap dijawab lewat RAG, jadi pilihan ini tidak mengubah arah jawaban asisten. `status_akun` dan `status_pengajuan` masuk `status_transaksi` karena sama-sama dijawab dari data back-end milik anggota.
- Salam dan ucapan terima kasih sengaja tidak dimasukkan; tangani dengan aturan sederhana sebelum model dipanggil.
- Isi `ketentuan_gadai.md` mengikuti keputusan rapat tim dan Project Plan. Ketentuan telah dikonfirmasi PIC dan tim Full-Stack pada 22 November 2026; bagian berstatus `ke_pengurus` (K-13) berisi hal di luar layanan aplikasi yang diarahkan ke pengurus.

## 7. Pemeliharaan

Kalimat baru ditambahkan ke `src/kalimat_sumber.tsv` mengikuti pedoman pelabelan, lalu notebook dijalankan ulang untuk membangun ulang `korpus_intent.csv`. Setiap perubahan ketentuan koperasi diperbarui di `ketentuan_gadai.md` dan `faq_cadangan.csv` dengan menaikkan nomor versi.

## 8. Riwayat versi

| Versi | Tanggal | Perubahan |
|---|---|---|
| 0.1 | 19 Nov 2026 | Versi awal dengan dua skema label (`intent_a`, `intent_b`) |
| 0.2 | 22 Nov 2026 | Sampel uji kesepakatan label dihapus; hanya satu skema label (`intent_a`); kolom `intent_b` dihapus; seluruh kalimat diperiksa manual; dokumen ketentuan menjadi 14 bagian (paragraf petunjuk dipindah ke README; K-13 diperluas dan K-14 ditambahkan untuk hal yang belum ditetapkan koperasi). Isi `id`, `teks`, `intent_a`, dan `split` tidak berubah dari versi 0.1 |
| 0.3 | 22 Nov 2026 | Dokumen ketentuan diperbarui dari konfirmasi PIC, tim Full-Stack, dan Daftar Jenis Barang Gadai: daftar 10 jenis dan 58 merek, persentase pinjaman per jenis, syarat anggota, dokumen per jenis barang, format berkas, jumlah barang, metode bayar, aturan tebus, pembelian kembali barang lelang, jam buka, dan pencairan tunai. Bagian K-13 dan K-14 digabung menjadi K-13 (13 bagian). FAQ diperbarui menjadi 49 pasangan. Korpus tidak berubah |
| 1.0 | 22 Nov 2026 | Versi final. Jam buka menjadi setiap hari pukul 07.00 kecuali hari libur; nomor WhatsApp dan penambahan pinjaman dihapus; ketentuan dokumen motor mengikuti jawaban PIC apa adanya; status K-13 diganti dari `menunggu_pic` menjadi `ke_pengurus` |
| 1.1 | 23 Nov 2026 | Label 5 kelas `intent_a` diganti label 6 kelas `intent` di `korpus_intent.csv` dan `faq_cadangan.csv`, agar sama dengan repo `gadai-ksp-cempaka` (README `ai-service/` dan CHECK constraint `CK_PercakapanAsisten_intent`). Diturunkan dari `topik` (korpus) dan dari `rujukan` (FAQ: K-03 → `jenis_barang`; K-08, K-09, serta F25 dan F29 → `cara_tebus`). Kolom `intent_a` dihapus. Padanan lama: `tanya_ketentuan` → `ketentuan_gadai` + `jenis_barang`; `panduan_transaksi` → `cara_tebus` + `ketentuan_gadai`; `cek_status` → `status_transaksi`. Ditambah 75 kalimat sintetis (Q0376–Q0450: `jenis_barang` 45, `cara_tebus` 16, `cara_bayar` 12, `denda` 1, `lelang` 1) berdasarkan K-03, K-08, K-09, dan K-10 sehingga keenam intent masing-masing 75 kalimat; kalimat tambahan sudah diperiksa manual. Isi `id`, `teks`, dan `topik` kalimat lama tidak berubah, tetapi 106 kalimat lama berpindah `split` karena pembagian 80/20 diulang pada 450 kalimat. Jam tutup kantor (19.00) ditambahkan ke K-01 dan FAQ F48 |

## 9. Referensi

Gebru, T., Morgenstern, J., Vecchione, B., Vaughan, J. W., Wallach, H., Daumé III, H., & Crawford, K. (2021). Datasheets for datasets. *Communications of the ACM, 64*(12), 86–92. https://doi.org/10.1145/3458723


Larson, S., Mahendran, A., Peper, J. J., Clarke, C., Lee, A., Hill, P., Kummerfeld, J. K., Leach, K., Laurenzano, M. A., Tang, L., & Mars, J. (2019). An evaluation dataset for intent classification and out-of-scope prediction. In *Proceedings of the 2019 Conference on Empirical Methods in Natural Language Processing and the 9th International Joint Conference on Natural Language Processing (EMNLP-IJCNLP)* (pp. 1311–1316). Association for Computational Linguistics. https://doi.org/10.18653/v1/D19-1131

