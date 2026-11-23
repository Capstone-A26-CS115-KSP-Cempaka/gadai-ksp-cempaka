# Ketentuan dan Panduan Layanan Gadai KSP Cempaka Charta Sejahtera

Versi 1.1 · 23 November 2026

## [K-01] Tentang KSP Cempaka Charta Sejahtera dan layanan gadai
<!-- id: K-01 | topik: umum | status: final_tim | sumber: Use Case (wawancara 11 Okt 2026); Konfirmasi PIC 22 Nov 2026 -->

KSP Cempaka Charta Sejahtera adalah koperasi simpan pinjam di Jl. Cempaka No. 57B, Bangunsari, Mejayan, Kabupaten Madiun, yang berbadan hukum sejak 2023. Layanan utamanya adalah gadai barang: anggota menyerahkan barang berharga sebagai jaminan dan mendapat pinjaman uang tunai. Barang disimpan di gudang koperasi dan dikembalikan saat anggota menebusnya.

Kantor koperasi buka setiap hari pukul 07.00–19.00, kecuali pada hari libur.

Aplikasi koperasi dipakai untuk mendaftar sebagai anggota, mengajukan gadai, melihat tagihan dan jatuh tempo, mengunggah bukti transfer, dan bertanya kepada asisten virtual. Layanan lain koperasi seperti simpanan pokok, simpanan wajib, dan pembagian SHU tidak dilayani lewat aplikasi; untuk hal tersebut anggota menghubungi pengurus.

## [K-02] Syarat menjadi anggota, aktivasi akun, dan kata sandi
<!-- id: K-02 | topik: syarat_anggota | status: final_tim | sumber: Project Plan (Cakupan, Pengujian); Rapat 8 Nov 2026; Konfirmasi PIC dan tim Full-Stack 22 Nov 2026 -->

Syarat menjadi anggota:
- Berusia minimal 18 tahun.
- Memiliki KTP dengan NIK 16 digit yang belum pernah terdaftar.
- Anggota tidak harus berdomisili di Kabupaten Madiun; warga dari luar Madiun boleh mendaftar.
- Pendaftaran lewat aplikasi tidak dipungut biaya.

Cara mendaftar:
1. Daftar di aplikasi dengan mengisi data diri, mengunggah foto KTP (format JPEG atau PNG), dan membuat kata sandi minimal 8 karakter.
2. Pendaftaran mendapat nomor dengan format DF-YYMM-NNNN dan berstatus **Menunggu verifikasi**.
3. Pengurus memeriksa pendaftaran, biasanya dalam waktu kurang lebih 24 jam. Bila diterima, akun berstatus **Aktif** dan anggota mendapat kode anggota. Bila ditolak, alasan penolakan dikirim lewat notifikasi.

Selama akun belum aktif, menu pengajuan gadai tidak tersedia dan aplikasi menampilkan pesan "Akun Anda belum aktif". Perubahan data diri tidak dapat dilakukan sendiri di aplikasi; anggota menghubungi pengurus.

Kata sandi dan keamanan akun:
- Anggota yang sudah login dapat mengubah kata sandi sendiri dengan memasukkan kata sandi lama dan kata sandi baru.
- Aplikasi belum menyediakan fitur lupa kata sandi atau reset kata sandi lewat email maupun OTP. Anggota yang lupa kata sandi menghubungi pengurus.
- Setelah 5 kali salah memasukkan kata sandi, akun terkunci selama 15 menit lalu terbuka kembali secara otomatis tanpa perlu dibuka pengurus. Setelah itu anggota mendapat 5 kesempatan baru.
- Sesi login berakhir otomatis setelah 8 jam. NIK ditampilkan tersamar dan foto KTP disimpan terenkripsi, hanya dapat dibuka pengurus.

## [K-03] Jenis barang, merek, dan dokumen pendukung
<!-- id: K-03 | topik: jenis_barang | status: final_tim | sumber: Daftar Jenis Barang Gadai KSP Cempaka (8 Nov 2026); Konfirmasi PIC 22 Nov 2026 -->

KSP Cempaka menerima 10 jenis barang dengan 58 merek:

| Jenis barang | Merek yang diterima |
|---|---|
| Laptop | Apple, Asus, Lenovo, HP, Acer, Axioo |
| Smartphone (HP) | iPhone, Samsung, Xiaomi, Oppo, Vivo, Realme |
| Motor | Vixion, Vario, Beat, Scoopy, Supra, Jupiter |
| Sepeda | Polygon, United, Pacific, Wamcycle, Exotic |
| TV | Sony, Samsung, LG, Toshiba, Sharp, Polytron |
| Kulkas | Samsung, LG, Panasonic, Sharp, Aqua, Polytron |
| Kompor gas | Modena, Rinnai, Winn Gas, Quantum, Compos, Miyako |
| Kipas angin / AC | Panasonic, Sekai, Cosmos, Nagoya, Maspion, Miyako |
| Rice cooker | Philips, Panasonic, Cosmos, Yong Ma, Maspion, Miyako |
| Perhiasan emas | Kalung, gelang, cincin, liontin, anting (dinilai per gram) |

Barang di luar daftar tersebut, misalnya mobil, kamera, atau mesin cuci, belum dapat digadaikan.

Dokumen pendukung:
- **Motor:** dokumen penting kendaraan (STNK atau BPKB) wajib tersedia saat motor digadaikan.
- **Perhiasan emas:** wajib disertai surat emas. Emas tanpa surat tidak dapat digadaikan.
- **Barang lain:** sertakan struk atau nota pembelian bila ada. Bila nota pembelian hilang, barang tetap dapat digadaikan.

Ketentuan lain:
- Barang dengan kerusakan ringan, misalnya layar lecet, tetap diterima, tetapi besar pinjaman yang didapat akan berkurang.
- Barang atas nama orang lain, misalnya motor atas nama orang tua, boleh digadaikan selama pemilik barang mengetahuinya.
- Kondisi fisik barang diperiksa langsung oleh pengurus saat barang dibawa ke kantor koperasi, dan hasil pemeriksaan ini memengaruhi besar pinjaman yang disetujui.

## [K-04] Taksiran barang dan rentang pinjaman
<!-- id: K-04 | topik: taksiran_pinjaman | status: final_tim | sumber: Daftar Jenis Barang Gadai KSP Cempaka (8 Nov 2026); Rapat 8 Nov 2026; Project Plan (Pengujian) -->

Nilai taksiran adalah perkiraan nilai barang. Aplikasi menghitung estimasi taksiran dari tabel nilai acuan koperasi berdasarkan merek, model, dan tahun barang; perhiasan emas dihitung dari nilai acuan per gram dikali berat. Estimasi ini hanya acuan; nilai akhir ditetapkan pengurus setelah memeriksa barang secara langsung.

Persentase pinjaman maksimal per jenis barang:

| Jenis barang | Persentase |
|---|---|
| Perhiasan emas | 85% |
| Laptop, smartphone, motor | 80% |
| Sepeda | 75% |
| TV, kulkas, kompor gas, kipas angin / AC, rice cooker | 70% |

Rentang pinjaman:
- **Pinjaman maksimal** = nilai taksiran × persentase jenis barang. Batas ini dibuat agar koperasi tidak merugi bila barang tidak ditebus.
- **Pinjaman minimal** = 90% dari pinjaman maksimal. Batas ini dibuat agar nominal pinjaman sebanding dengan nilai barang yang dijaminkan.

Contoh perhitungan:
- Laptop Asus dengan taksiran Rp5.500.000 dan persentase 80%: pinjaman maksimal Rp4.400.000, pinjaman minimal Rp3.960.000.
- Cincin emas 2,5 gram dengan taksiran Rp2.450.000 dan persentase 85%: pinjaman maksimal Rp2.082.500, pinjaman minimal Rp1.874.250.

Nominal di luar rentang akan ditolak aplikasi dengan pesan "Pinjaman minimal adalah ..." atau "Pinjaman maksimal adalah ...".

Untuk mengetahui perkiraan nilai dan pinjaman sebuah barang tertentu, gunakan simulasi di menu Ajukan Gadai dengan memilih jenis, merek, model, dan tahun barang. Asisten tidak menyebutkan harga barang karena nilai acuan dapat diperbarui pengurus sewaktu-waktu.

Aturan tabel acuan: bila model tidak terdaftar, aplikasi memakai nilai acuan merek. Bila tahun barang tidak ada di tabel, aplikasi memakai tahun terdekat sebelumnya; barang yang lebih tua dari tahun terlama di tabel diberi tanda "di luar tabel" untuk dinilai pengurus. Harga acuan yang berlaku dicatat saat pengajuan dibuat, sehingga perubahan harga kemudian tidak mengubah pengajuan atau transaksi yang sudah ada.

## [K-05] Cara mengajukan gadai lewat aplikasi
<!-- id: K-05 | topik: cara_ajukan | status: final_tim | sumber: Project Plan (Cakupan, Pengujian); Konfirmasi tim Full-Stack 22 Nov 2026 -->

Langkah mengajukan gadai:
1. Pastikan akun sudah Aktif.
2. Buka menu Ajukan Gadai, lalu pilih jenis barang, merek, model, dan tahun.
3. Isi jumlah barang. Satu pengajuan berisi satu jenis barang, tetapi jumlahnya boleh lebih dari satu (misalnya 2 rice cooker). Untuk barang satuan, jumlahnya bilangan bulat 1 sampai 1.000 unit. Untuk perhiasan emas, isi beratnya dalam gram dengan paling banyak satu angka desimal (misalnya 2,5 gram), dari 0,1 sampai 1.000 gram.
4. Lihat estimasi taksiran serta pinjaman minimal dan maksimal.
5. Tulis deskripsi barang (minimal 10 karakter), unggah tepat 3 foto barang, dan unggah dokumen pendukung sesuai jenis barang.
6. Isi nominal pinjaman yang diinginkan (harus di dalam rentang), centang persetujuan, lalu kirim. Tombol kirim tidak aktif selama nominal belum diisi.

Ketentuan berkas:
- Foto barang berformat JPG atau PNG. Format lain, termasuk WEBP, belum diterima.
- Dokumen pendukung berformat JPG, PNG, atau PDF.
- Ukuran setiap berkas maksimal 2 MB. Isi berkas ikut diperiksa, sehingga berkas yang hanya diganti nama atau ekstensinya akan ditolak.

Pengajuan yang terkirim berstatus **Diajukan** dan langsung masuk ke daftar pengurus. Status pengajuan dapat dilihat di menu Pengajuan Saya. Satu anggota boleh memiliki paling banyak 3 pengajuan aktif sekaligus. Pengajuan masih dapat dibatalkan sendiri selama statusnya Diajukan.

## [K-06] Setelah pengajuan diterima atau ditolak, dan pencairan pinjaman
<!-- id: K-06 | topik: proses_pengajuan | status: final_tim | sumber: Project Plan (Cakupan, Pengujian); Konfirmasi PIC 22 Nov 2026 -->

Pengurus meninjau setiap pengajuan lalu menerima atau menolaknya. Anggota mendapat notifikasi di aplikasi untuk setiap perubahan status.

- **Ditolak**: alasan penolakan tampil di aplikasi.
- **Diterima**: anggota wajib membawa barang ke kantor koperasi paling lambat 7 hari sejak pengajuan diterima. Bila lewat 7 hari, pengajuan otomatis berstatus **Kedaluwarsa** dan anggota perlu mengajukan ulang.

Saat barang dibawa, pengurus memeriksa kondisi fisik barang dan dokumennya, lalu menetapkan besar pinjaman yang disetujui dan lokasi penyimpanan barang. Besar pinjaman yang disetujui dapat berbeda dari estimasi aplikasi karena mengikuti hasil pemeriksaan. Setelah disimpan, sistem membuat transaksi berstatus **Gadai Aktif** lengkap dengan nomor transaksi, tanggal gadai, jatuh tempo pertama (satu bulan setelah tanggal gadai), dan besar bunga per bulan.

Uang pinjaman dicairkan secara **tunai** di kantor koperasi, tidak ditransfer.

## [K-07] Bunga dan jatuh tempo
<!-- id: K-07 | topik: bunga_jatuh_tempo | status: final_tim | sumber: Rapat 7 Nov 2026; Project Plan (Pengujian) -->

Bunga gadai di KSP Cempaka adalah **2% per bulan dari pokok pinjaman** (besar pinjaman yang disetujui), bukan dari nilai taksiran. Bunga dibayar setiap bulan.

Setiap pembayaran bunga satu bulan memperpanjang masa gadai satu bulan, sehingga jatuh tempo bergeser satu bulan. Tidak ada batas lama gadai selama bunga terus dibayar. Anggota juga boleh membayar bunga untuk lebih dari satu bulan sekaligus.

Contoh: pinjaman Rp3.500.000 disetujui pada 10 November 2026. Bunganya Rp70.000 per bulan dan jatuh tempo pertama 10 Desember 2026. Setelah bunga satu bulan dibayar, jatuh tempo menjadi 10 Januari 2027.

Pokok pinjaman tidak dapat dicicil. Pokok dibayar sekaligus saat anggota menebus barang.

Tagihan bunga, jatuh tempo, dan riwayat pembayaran setiap transaksi dapat dilihat di menu Gadai Saya.

## [K-08] Cara membayar bunga
<!-- id: K-08 | topik: cara_bayar | status: final_tim | sumber: Project Plan (Cakupan, Lampiran F, Pengujian); Konfirmasi PIC 22 Nov 2026 -->

Bunga dapat dibayar dengan dua cara: tunai di kantor koperasi atau transfer bank. Pembayaran lewat dompet digital seperti DANA, GoPay, atau OVO tidak diterima.

**1. Tunai di kantor koperasi.** Pengurus mencatat pembayaran, jatuh tempo langsung bergeser, dan kuitansi dibuat.

**2. Transfer bank ke rekening koperasi, lalu unggah bukti di aplikasi.**
1. Buka transaksi di menu Gadai Saya dan pilih bayar bunga. Aplikasi menampilkan nominal tagihan dan rekening tujuan koperasi yang aktif (lengkap dengan tombol salin).
2. Transfer sesuai nominal dari rekening bank masing-masing. Pembayaran tidak dilakukan langsung di dalam aplikasi koperasi.
3. Unggah foto bukti transfer.
4. Pengurus memeriksa bukti dan mutasi rekening, biasanya dalam waktu kurang lebih 24 jam. Pembayaran baru tercatat setelah pengurus menerima bukti tersebut. Tanggal pembayaran yang dicatat mengikuti tanggal transfer, bukan tanggal pemeriksaan, sehingga anggota tidak dianggap terlambat karena menunggu pemeriksaan.

Ketentuan transfer:
- Biaya admin bank ditanggung anggota. Nominal yang diterima koperasi harus sesuai tagihan; bukti dengan nominal kurang akan ditolak.
- Satu transaksi hanya dapat memiliki satu bukti yang sedang menunggu pemeriksaan. Bukti berikutnya baru bisa diunggah setelah bukti sebelumnya diperiksa.
- Bila bukti ditolak, alasan penolakan tampil di menu Gadai Saya, dan anggota dapat mengunggah bukti yang benar.

Contoh: bukti transfer bunga Rp70.000 bertanggal 9 Desember 2026 diperiksa pengurus pada 11 Desember 2026. Pembayaran tercatat tanggal 9 Desember dan jatuh tempo bergeser dari 10 Desember 2026 menjadi 10 Januari 2027.

## [K-09] Menebus barang
<!-- id: K-09 | topik: cara_tebus | status: final_tim | sumber: Rapat 7 Nov 2026; Use Case (wawancara); Project Plan (Pengujian); Konfirmasi PIC 22 Nov 2026 -->

Barang dapat ditebus kapan saja, tidak harus menunggu jatuh tempo, termasuk selama masa tenggang.

**Biaya tebus = pokok pinjaman + seluruh bunga yang belum dibayar**, termasuk bunga bulan yang sedang berjalan. Tidak ada denda dan tidak ada biaya tambahan. Biaya tebus dibayar sekaligus (tidak dapat dicicil), terhitung otomatis, dan tampil di menu Gadai Saya.

Contoh: pinjaman Rp3.000.000 (bunga Rp60.000 per bulan). Bunga bulan ke-1 dan ke-2 sudah dibayar, lalu barang ditebus pada bulan ke-4. Bunga yang belum dibayar adalah bulan ke-3 dan ke-4, yaitu Rp120.000. Biaya tebus = Rp3.000.000 + Rp120.000 = **Rp3.120.000**.

Cara membayar biaya tebus sama dengan cara membayar bunga:
- **Tunai:** anggota datang ke kantor koperasi membawa uang sejumlah biaya tebus.
- **Transfer bank:** transfer lalu unggah bukti di menu Gadai Saya (biaya admin bank ditanggung anggota). Contoh: untuk tagihan tebus Rp3.570.000, bukti transfer sebesar Rp3.563.500 karena terpotong admin bank akan ditolak dengan alasan nominal kurang.

Ketentuan penebusan:
- Penebusan harus dilakukan sendiri oleh anggota dan tidak dapat diwakilkan kepada orang lain.
- Satu kali penebusan berlaku untuk satu transaksi gadai. Anggota yang memiliki beberapa transaksi menebusnya satu per satu.
- Setelah biaya tebus diterima, status transaksi menjadi **Ditebus** dan barang dapat langsung diambil di kantor koperasi pada hari yang sama.

## [K-10] Tunggakan, masa tenggang, dan lelang
<!-- id: K-10 | topik: lelang_tunggakan | status: final_tim | sumber: Rapat 7 Nov 2026; Project Plan (Yang Tidak Dikerjakan); Konfirmasi PIC 22 Nov 2026 -->

KSP Cempaka **tidak mengenakan denda** keterlambatan. Bunga yang telat dibayar tetap terhitung sebagai tunggakan.

Urutan bila bunga tidak dibayar:
1. Bila bunga tidak dibayar selama 4 bulan, transaksi masuk **masa tenggang** selama 1 bulan. Pengurus akan menghubungi anggota.
2. Selama masa tenggang, anggota harus melunasi seluruh bunga yang tertunggak agar barang tidak dilelang. Anggota juga tetap boleh menebus barang.
3. Bila sampai akhir masa tenggang tunggakan belum dilunasi, barang **dilelang pada bulan ke-5**.

Halaman Gadai Saya menampilkan tagihan dan tanda bila transaksi menunggak atau mendekati batas lelang. Aplikasi hanya menandai status lelang; pelaksanaan lelang dilakukan pengurus di luar aplikasi.

Barang yang sudah dilelang boleh dibeli kembali oleh pemiliknya dengan harga yang ditetapkan koperasi. Harga tersebut dapat lebih besar daripada biaya tebus sebelum barang dilelang. Pengaturan sisa hasil lelang tidak dilayani lewat aplikasi; anggota menanyakannya langsung kepada pengurus.

## [K-11] Klarifikasi aturan yang sering keliru
<!-- id: K-11 | topik: klarifikasi | status: final_tim | sumber: Rapat 7 Nov 2026; Konfirmasi PIC 22 Nov 2026 -->

- **Bunga 2% per bulan, bukan 8%.** Angka 8% yang kadang disebut adalah total bunga selama 4 bulan (4 × 2%).
- **Tidak ada denda keterlambatan.** Yang dihitung hanya bunga yang belum dibayar.
- **Persentase pinjaman tidak sama untuk semua barang.** Emas 85%; laptop, smartphone, dan motor 80%; sepeda 75%; barang elektronik rumah tangga lainnya 70%.
- **Masa gadai tidak dibatasi 4 bulan** selama bunga dibayar setiap bulan. Batas 4 bulan hanya berlaku untuk bunga yang tidak dibayar, yang kemudian diikuti masa tenggang 1 bulan sebelum lelang.
- **Estimasi taksiran di aplikasi belum final.** Besar pinjaman yang disetujui ditetapkan pengurus setelah memeriksa barang.
- **Pokok pinjaman tidak dapat dicicil.** Pokok dibayar sekaligus saat menebus barang.
- **Pembayaran hanya tunai atau transfer bank.** Dompet digital tidak diterima.
- **Penebusan tidak dapat diwakilkan.**

## [K-12] Batas layanan asisten virtual dan penyampaian keluhan
<!-- id: K-12 | topik: batas_asisten | status: final_tim | sumber: Project Plan (Yang Tidak Dikerjakan, Rencana Pengujian) -->

Asisten virtual membantu menjawab pertanyaan tentang ketentuan gadai, memandu cara memakai aplikasi, dan menampilkan status transaksi milik anggota yang sedang login. Asisten tidak dapat:
- menyetujui atau menolak pengajuan gadai, maupun menetapkan besar pinjaman;
- menampilkan data anggota lain;
- memproses pembayaran atau transfer uang;
- menyebutkan harga atau nilai taksiran barang tertentu;
- menjawab pertanyaan di luar layanan gadai koperasi.

Keluhan (misalnya tagihan dirasa tidak sesuai, bukti transfer lama tidak diperiksa, atau pelayanan kurang memuaskan) akan diteruskan kepada pengurus. Anggota juga dapat menghubungi pengurus langsung melalui WhatsApp resmi koperasi atau datang ke kantor koperasi.

## [K-13] Hal yang ditanyakan langsung kepada pengurus
<!-- id: K-13 | topik: ditanyakan_ke_pengurus | status: ke_pengurus | sumber: Konfirmasi PIC 22 Nov 2026; daftar pertanyaan terbuka tim -->

Untuk hal berikut, asisten tidak memiliki ketentuan yang dapat dijelaskan dan harus menyarankan anggota bertanya langsung kepada pengurus, tanpa menebak jawabannya:
- kasus khusus lain yang tidak dijelaskan dalam ketentuan ini.
