# Data Asisten Virtual KSP Cempaka (Data Science → Gen AI)

Bagian Data Science, Capstone Asah 2026 · Tim UPN Terbang (A26-CS115) · Dennis Ardiyansyah · Versi 1.1

Folder ini berisi data yang disiapkan tim Data Science untuk asisten virtual anggota KSP Cempaka Charta Sejahtera:

1. **Dokumen ketentuan gadai** (`ketentuan_gadai.md`) sebagai basis pengetahuan RAG.
2. **Korpus pertanyaan berlabel intent** (`korpus_intent.csv`) untuk melatih dan menguji model klasifikasi intent tim Gen AI.

Seluruh kalimat korpus adalah **data sintetis** (bukan chat asli anggota). Cara pembuatan dan keterbatasannya dijelaskan di `kamus_data.md`.

## Isi folder

```
.
├── README.md                  ← file ini
├── ketentuan_gadai.md         ← basis pengetahuan RAG (K-01 s.d. K-13)
├── faq_cadangan.csv           ← 49 tanya-jawab cadangan bila model generatif gagal
├── korpus_intent.csv          ← 450 kalimat berlabel intent (360 train / 90 test)
├── kamus_data.md              ← kamus data, cara pembuatan, keterbatasan, referensi
├── pedoman_pelabelan.md       ← definisi topik dan aturan pelabelan
├── requirements.txt           ← daftar library Python
├── .gitignore
└── src/
    ├── kalimat_sumber.tsv     ← sumber kalimat (diedit bila menambah data)
    └── qc_korpus_intent.ipynb ← pengecekan kualitas & pembangunan korpus_intent.csv
```

## Intent dan arah jawaban

Korpus dan FAQ memakai kolom label `intent` (6 kelas). Label ini sama dengan README `ai-service/` di repo `gadai-ksp-cempaka` dan dengan CHECK constraint `CK_PercakapanAsisten_intent` di basis data; label lain akan ditolak saat disimpan ke tabel `PercakapanAsisten`.

| `intent` | Topik asal | Jumlah (train/test) | Contoh | Arah jawaban |
|---|---|---|---|---|
| `ketentuan_gadai` | bunga, taksiran_pinjaman, lelang, denda, syarat_anggota, cara_ajukan, cara_daftar | 75 (60/15) | "bunga brp persen min" | RAG dari `ketentuan_gadai.md` |
| `jenis_barang` | jenis_barang | 75 (60/15) | "gadai laptop bs gk min" | RAG dari `ketentuan_gadai.md` |
| `cara_tebus` | cara_tebus, cara_bayar | 75 (60/15) | "cr tebus brg gmn min" | RAG dari `ketentuan_gadai.md` |
| `status_transaksi` | status_pengajuan, status_transaksi, status_pembayaran, status_akun | 75 (60/15) | "jatuh tempo motor aku tanggal berapa ya" | Data back-end milik anggota yang login |
| `keluhan` | keluhan | 75 (60/15) | "udah 2 hari bukti aku ga dicek-cek, gimana sih" | Templat `faq_cadangan.csv` F37, lalu diteruskan ke pengurus |
| `di_luar_konteks` | koperasi_non_gadai, permintaan_terlarang, umum | 75 (60/15) | "Berikan resep nasi goreng yang enak." | Templat penolakan `faq_cadangan.csv` F35/F36 |

Tiga intent pertama sama-sama dijawab lewat RAG, jadi pengelompokan topik `cara_ajukan`, `cara_daftar`, dan `cara_bayar` tidak mengubah arah jawaban asisten.

Keenam kelas seimbang, masing-masing 75 kalimat. Bila model generatif (Gemini) gagal atau kuotanya habis, gunakan `faq_cadangan.csv` sebagai jawaban cadangan. FAQ disimpan terpisah dan **tidak** dimasukkan ke database vektor.

## Setup environment

Membutuhkan Python 3.10 atau lebih baru.

```bash
python -m venv .venv
# Windows
.venv\Scripts\activate
# macOS / Linux
source .venv/bin/activate

pip install -r requirements.txt
```

## Menjalankan pengecekan kualitas korpus

1. Buka `src/qc_korpus_intent.ipynb` di Jupyter atau VS Code, lalu pilih kernel dari `.venv`.
2. Jalankan semua sel (**Run All**). Notebook membaca `src/kalimat_sumber.tsv` dan menulis ulang `korpus_intent.csv`.
3. Periksa hasilnya: duplikat harus 0, kalimat uji dengan skor kemiripan ≥ ambang harus 0, dan proporsi setiap `intent` sama di data latih dan uji.

Untuk menambah kalimat, edit `src/kalimat_sumber.tsv` (kolom `topik`, `ragam`, `teks`, dipisah tab) sesuai `pedoman_pelabelan.md`, lalu jalankan ulang notebook. Jangan mengedit `korpus_intent.csv` secara langsung.

## Memakai korpus intent

```python
import pandas as pd

df = pd.read_csv("korpus_intent.csv")
train, test = df[df.split == "train"], df[df.split == "test"]
X_train, y_train = train.teks, train.intent
X_test, y_test = test.teks, test.intent
```

Kolom `teks` belum di-preprocessing; tahap preprocessing dikerjakan tim Gen AI.

## Memakai dokumen ketentuan (RAG)

**Struktur.** `ketentuan_gadai.md` terdiri atas 13 bagian (`## [K-01]` s.d. `## [K-13]`, 97–315 kata per bagian). Setiap bagian ditulis berdiri sendiri sehingga tetap dapat dipahami saat diambil sebagai satu potongan (chunk). Judul dan baris versi di atas K-01 bukan isi dan tidak perlu di-embed.

| ID | Topik | Status |
|---|---|---|
| K-01 | Tentang koperasi, layanan gadai, dan jam buka | final_tim |
| K-02 | Syarat anggota, aktivasi akun, dan kata sandi | final_tim |
| K-03 | Jenis barang, 58 merek, dan dokumen pendukung | final_tim |
| K-04 | Taksiran, persentase per jenis, dan rentang pinjaman | final_tim |
| K-05 | Cara mengajukan gadai, jumlah barang, dan format berkas | final_tim |
| K-06 | Setelah pengajuan diterima/ditolak dan pencairan tunai | final_tim |
| K-07 | Bunga dan jatuh tempo | final_tim |
| K-08 | Cara membayar bunga | final_tim |
| K-09 | Menebus barang | final_tim |
| K-10 | Tunggakan, masa tenggang, dan lelang | final_tim |
| K-11 | Klarifikasi aturan yang sering keliru | final_tim |
| K-12 | Batas layanan asisten dan keluhan | final_tim |
| K-13 | Hal yang ditanyakan langsung kepada pengurus | ke_pengurus |

**Metadata.** Tepat di bawah setiap judul ada satu baris komentar HTML, misalnya:

```
<!-- id: K-07 | topik: bunga_jatuh_tempo | status: final_tim | sumber: Rapat 7 Nov 2026; Project Plan (Pengujian) -->
```

`id` dipakai sebagai sumber yang dicantumkan di jawaban. `status: final_tim` berarti aturan sudah ditetapkan (keputusan tim atau konfirmasi PIC); `status: ke_pengurus` berarti hal tersebut di luar layanan aplikasi, sehingga asisten mengarahkan anggota ke pengurus. Pisahkan baris ini dari teks sebelum di-embed dan simpan sebagai metadata chunk.

**Contoh chunking** (satu bagian = satu chunk):

```python
import re

teks = open("ketentuan_gadai.md", encoding="utf-8").read()
bagian = re.split(r"\n(?=## \[K-\d\d\])", teks)[1:]      # buang judul dokumen

chunks = []
for b in bagian:
    meta_txt = re.search(r"<!-- (.*?) -->", b).group(1)
    meta = dict(x.split(": ", 1) for x in meta_txt.split(" | "))
    isi = re.sub(r"<!--.*?-->\n?", "", b).strip()         # teks tanpa metadata
    chunks.append({"id": meta["id"], "text": isi, "metadata": meta})
```

**Aturan untuk prompt asisten:**

1. Jawab hanya dari potongan yang diambil, dan cantumkan sumbernya (misalnya "Sumber: K-07").
2. Bila potongan berasal dari bagian berstatus `ke_pengurus` (K-13), jangan menebak; sarankan anggota bertanya langsung ke pengurus.
3. Jangan menyebutkan harga atau nilai taksiran barang tertentu; arahkan ke simulasi di menu Ajukan Gadai (K-04).
4. Angka contoh di dokumen (Rp70.000, Rp3.120.000, dan lainnya) sudah dicocokkan dengan kasus uji aplikasi. Bila menjawab dengan angka, utamakan contoh tersebut daripada menghitung sendiri.

**Sengaja tidak dimasukkan ke RAG:** tabel harga barang (diubah pengurus lewat Master Data sehingga cepat basi; angka terbaru ada di endpoint estimasi aplikasi), nomor rekening koperasi (ditampilkan aplikasi), dan data pribadi anggota.

**Hasil pengecekan:** seluruh rujukan di `faq_cadangan.csv` mengarah ke bagian yang ada. Pada uji pencarian sederhana (TF-IDF karakter) dengan 150 kalimat korpus ber-intent `ketentuan_gadai`, `jenis_barang`, dan `cara_tebus`, 90% menemukan bagian yang benar di 3 hasil teratas. Seluruh pertanyaan di korpus kini memiliki jawaban di dokumen, kecuali hal yang memang diarahkan ke pengurus (K-13).

## Keterbatasan dan yang masih ditunggu

- Data korpus sintetis dan dilabeli oleh satu orang mengikuti `pedoman_pelabelan.md`, sehingga skor model pada data uji kemungkinan lebih tinggi daripada pada pertanyaan anggota sungguhan.
- Tidak ada data pribadi anggota. Nama dan nomor transaksi di dalam kalimat bersifat fiktif.
- Ketentuan sudah dikonfirmasi PIC dan tim Full-Stack pada 22 November 2026. 
- Tabel nilai taksiran per merek sengaja tidak dimasukkan ke RAG; persentase pinjaman per jenis barang sudah dimasukkan (K-04).
