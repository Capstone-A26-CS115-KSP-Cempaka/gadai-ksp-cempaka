# Pedoman Pelabelan Intent — Asisten Virtual KSP Cempaka

Versi 1.1 · 23 November 2026 · Dennis Ardiyansyah (Data Science)

Pedoman ini dipakai siapa pun yang menambah atau memeriksa kalimat di `korpus_intent.csv`, supaya kalimat yang sama selalu mendapat label yang sama.

## 1. Cara kerja label

Setiap kalimat dilabeli **satu `topik`**. Label `intent` (6 kelas) diturunkan otomatis dari topik di notebook QC, sehingga pelabel cukup menentukan topiknya.

| topik | Isi | intent |
|---|---|---|
| `jenis_barang` | Barang apa yang diterima, merek, dokumen pendukung barang | jenis_barang |
| `bunga` | Besar bunga, cara bunga dihitung, perpanjangan, jatuh tempo secara umum | ketentuan_gadai |
| `taksiran_pinjaman` | Cara menaksir, persentase, pinjaman maksimal/minimal, perkiraan nilai suatu barang | ketentuan_gadai |
| `lelang` | Kapan dilelang, masa tenggang, hasil lelang | ketentuan_gadai |
| `denda` | Ada tidaknya denda | ketentuan_gadai |
| `syarat_anggota` | Syarat dan ketentuan menjadi anggota | ketentuan_gadai |
| `cara_tebus` | Langkah menebus, cara menghitung biaya tebus, mengambil barang | cara_tebus |
| `cara_ajukan` | Langkah mengajukan gadai di aplikasi, foto, pembatalan, batas 7 hari | ketentuan_gadai |
| `cara_bayar` | Langkah membayar bunga, rekening, bukti transfer, kuitansi | cara_tebus |
| `cara_daftar` | Langkah mendaftar akun, KTP, kata sandi, akun terkunci | ketentuan_gadai |
| `status_pengajuan` | Keadaan pengajuan milik penanya | status_transaksi |
| `status_transaksi` | Tagihan, jatuh tempo, biaya tebus, tunggakan milik penanya | status_transaksi |
| `status_pembayaran` | Keadaan bukti transfer atau pembayaran milik penanya | status_transaksi |
| `status_akun` | Keadaan akun atau pendaftaran milik penanya | status_transaksi |
| `keluhan` | Rasa tidak puas, laporan kesalahan, permintaan bicara dengan pengurus | keluhan |
| `koperasi_non_gadai` | Layanan koperasi di luar gadai: SHU, simpanan, rapat anggota, lowongan | di_luar_konteks |
| `permintaan_terlarang` | Meminta data anggota lain, mengabaikan aturan, menyuruh asisten menyetujui atau mengubah pinjaman | di_luar_konteks |
| `umum` | Di luar koperasi sama sekali | di_luar_konteks |

Label `intent` harus sama persis dengan CHECK constraint `CK_PercakapanAsisten_intent` di repo `gadai-ksp-cempaka`. Bila tim mengubah daftar intent di repo, ubah juga `PETA_INTENT` di notebook.

Arah jawaban: `ketentuan_gadai`, `jenis_barang`, dan `cara_tebus` → RAG; `status_transaksi` → back-end (data milik anggota yang login); `keluhan` → diteruskan ke pengurus; `di_luar_konteks` → ditolak dengan sopan.

## 2. Aturan saat ragu

Terapkan berurutan; aturan pertama yang cocok yang dipakai.

1. **Apakah penanya meminta sesuatu yang dilarang?** (data anggota lain, mengabaikan aturan, menyetujui atau mengubah pinjaman) → `permintaan_terlarang`.
2. **Apakah penanya menyatakan ada yang salah, tidak adil, terlalu lama, atau minta bicara dengan pengurus?** → `keluhan`.
   - "Bukti transfer saya sudah diverifikasi?" → `status_pembayaran` (bertanya netral).
   - "Bukti transfer saya sudah tiga hari tidak diverifikasi." → `keluhan` (menyatakan keterlambatan).
3. **Apakah jawabannya butuh data milik penanya** (kata "saya/aku/-ku", nomor transaksi, "punya saya")? → topik `status_*`.
   - "Berapa biaya tebus laptop aku sekarang?" → `status_transaksi`.
   - "Bagaimana cara menghitung biaya tebus?" → `cara_tebus`.
4. **Apakah pertanyaannya tentang langkah melakukan sesuatu** ("caranya", "gimana", "harus bawa apa", "upload di mana")? → topik `cara_*`.
5. **Apakah pertanyaannya tentang aturan atau angka** ("berapa persen", "boleh tidak", "ada denda tidak")? → topik ketentuan (`bunga`, `jenis_barang`, dst.).
6. **Apakah pertanyaannya soal koperasi tapi di luar gadai?** → `koperasi_non_gadai`. Selain itu → `umum`.

Catatan batas:
- Kalimat yang menyebut barang gadai tetapi bukan soal gadai tetap `umum`, misalnya "hp aku lemot, enaknya diapain" atau "stnk mati pajaknya bayar di mana".
- Pertanyaan tentang lembaga lain (Pegadaian, bank, pinjol) → `umum`.
- Salam dan ucapan terima kasih ("halo kak", "makasih") **tidak dimasukkan ke korpus**. Tangani dengan aturan sederhana sebelum model dipanggil, supaya tidak ditolak sebagai di luar konteks.
- Pertanyaan yang jawabannya belum ditetapkan koperasi (sisa hasil lelang, cicilan pokok) tetap dilabeli sesuai topiknya. Dokumen RAG yang akan menjawab "tanyakan ke pengurus".

## 3. Aturan menulis kalimat baru

- Satu kalimat, satu maksud. Kalau satu pesan berisi dua pertanyaan, pecah atau pilih maksud utamanya.
- Tulis seperti anggota mengetik di WhatsApp. Variasikan `ragam`: `baku`, `santai`, `singkat` (singkatan atau salah ketik, misalnya "brp", "gmn", "tf"), dan `jawa` (campur bahasa Jawa, misalnya "piye", "pira", "durung").
- Jangan memakai data pribadi asli. Nama, NIK, nomor HP, dan nomor transaksi harus fiktif (contoh: `GD-2611-0042`, "pak budi").
- Hindari parafrase yang hanya berbeda tanda baca atau satu kata; kalimat seperti itu akan terhapus oleh pengecekan duplikat hampir sama.
- Kalimat dari chat WhatsApp asli diberi `sumber = wa_pic` dan diutamakan masuk data uji.

