BEGIN TRY

BEGIN TRAN;

-- CreateTable
CREATE TABLE [dbo].[Pengguna] (
    [id] INT NOT NULL IDENTITY(1,1),
    [username] NVARCHAR(50) NOT NULL,
    [password_hash] NVARCHAR(100) NOT NULL,
    [peran] VARCHAR(10) NOT NULL,
    [gagal_login] TINYINT NOT NULL CONSTRAINT [Pengguna_gagal_login_df] DEFAULT 0,
    [terkunci_sampai] DATETIME2,
    [dibuat_pada] DATETIME2 NOT NULL CONSTRAINT [Pengguna_dibuat_pada_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [Pengguna_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [Pengguna_username_key] UNIQUE NONCLUSTERED ([username])
);

-- CreateTable
CREATE TABLE [dbo].[Anggota] (
    [id] INT NOT NULL IDENTITY(1,1),
    [pengguna_id] INT,
    [kode_anggota] VARCHAR(20),
    [kode_pendaftaran] VARCHAR(20),
    [nama_sesuai_ktp] NVARCHAR(100) NOT NULL,
    [alamat] NVARCHAR(200) NOT NULL,
    [nomor_telepon] VARCHAR(15) NOT NULL,
    [nik_hmac] VARBINARY(32),
    [nik_tersamar] VARCHAR(16),
    [ktp_berkas_id] INT,
    [status_akun] VARCHAR(10) NOT NULL,
    [alasan_tolak] NVARCHAR(200),
    [diverifikasi_oleh] INT,
    [diverifikasi_pada] DATETIME2,
    [sumber_data] VARCHAR(10) NOT NULL CONSTRAINT [Anggota_sumber_data_df] DEFAULT 'sintetis',
    [dibuat_pada] DATETIME2 NOT NULL CONSTRAINT [Anggota_dibuat_pada_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [Anggota_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [Anggota_pengguna_id_key] UNIQUE NONCLUSTERED ([pengguna_id]),
    CONSTRAINT [Anggota_kode_anggota_key] UNIQUE NONCLUSTERED ([kode_anggota]),
    CONSTRAINT [Anggota_kode_pendaftaran_key] UNIQUE NONCLUSTERED ([kode_pendaftaran]),
    CONSTRAINT [Anggota_nik_hmac_key] UNIQUE NONCLUSTERED ([nik_hmac]),
    CONSTRAINT [Anggota_ktp_berkas_id_key] UNIQUE NONCLUSTERED ([ktp_berkas_id])
);

-- CreateTable
CREATE TABLE [dbo].[Berkas] (
    [id] INT NOT NULL IDENTITY(1,1),
    [entitas] VARCHAR(20) NOT NULL,
    [entitas_id] INT NOT NULL,
    [nama_acak] VARCHAR(64) NOT NULL,
    [mime] VARCHAR(50) NOT NULL,
    [ukuran] INT NOT NULL,
    [isi] VARBINARY(max) NOT NULL,
    [sha256] CHAR(64) NOT NULL,
    [dibuat_pada] DATETIME2 NOT NULL CONSTRAINT [Berkas_dibuat_pada_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [Berkas_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[Notifikasi] (
    [id] INT NOT NULL IDENTITY(1,1),
    [pengguna_id] INT NOT NULL,
    [jenis] VARCHAR(30) NOT NULL,
    [judul] NVARCHAR(100) NOT NULL,
    [pesan] NVARCHAR(300) NOT NULL,
    [tautan] NVARCHAR(200),
    [dibaca] BIT NOT NULL CONSTRAINT [Notifikasi_dibaca_df] DEFAULT 0,
    [dibuat_pada] DATETIME2 NOT NULL CONSTRAINT [Notifikasi_dibuat_pada_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [Notifikasi_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[JejakAudit] (
    [id] BIGINT NOT NULL IDENTITY(1,1),
    [entitas] VARCHAR(30) NOT NULL,
    [entitas_id] INT NOT NULL,
    [aksi] VARCHAR(30) NOT NULL,
    [nilai_lama] NVARCHAR(max),
    [nilai_baru] NVARCHAR(max),
    [pelaku_id] INT,
    [ip] VARCHAR(45) NOT NULL,
    [waktu] DATETIME2 NOT NULL CONSTRAINT [JejakAudit_waktu_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [JejakAudit_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[ParameterGadai] (
    [kunci] VARCHAR(40) NOT NULL,
    [nilai] NVARCHAR(50) NOT NULL,
    [diubah_oleh] INT NOT NULL,
    [diubah_pada] DATETIME2 NOT NULL CONSTRAINT [ParameterGadai_diubah_pada_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [ParameterGadai_pkey] PRIMARY KEY CLUSTERED ([kunci])
);

-- CreateTable
CREATE TABLE [dbo].[JenisBarang] (
    [id] INT NOT NULL IDENTITY(1,1),
    [nama] NVARCHAR(50) NOT NULL,
    [kelompok] NVARCHAR(30) NOT NULL,
    [satuan] VARCHAR(5) NOT NULL,
    [persen_pinjaman_maks] DECIMAL(5,2) NOT NULL,
    [dokumen_wajib] NVARCHAR(300) NOT NULL,
    [pakai_tahun] BIT NOT NULL CONSTRAINT [JenisBarang_pakai_tahun_df] DEFAULT 1,
    [batas_umur_tahun] TINYINT,
    [aktif] BIT NOT NULL CONSTRAINT [JenisBarang_aktif_df] DEFAULT 1,
    CONSTRAINT [JenisBarang_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [JenisBarang_nama_key] UNIQUE NONCLUSTERED ([nama])
);

-- CreateTable
CREATE TABLE [dbo].[MerekBarang] (
    [id] INT NOT NULL IDENTITY(1,1),
    [jenis_barang_id] INT NOT NULL,
    [nama] NVARCHAR(50) NOT NULL,
    [nilai_acuan] BIGINT NOT NULL,
    [aktif] BIT NOT NULL CONSTRAINT [MerekBarang_aktif_df] DEFAULT 1,
    CONSTRAINT [MerekBarang_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [MerekBarang_jenis_barang_id_nama_key] UNIQUE NONCLUSTERED ([jenis_barang_id],[nama])
);

-- CreateTable
CREATE TABLE [dbo].[ModelBarang] (
    [id] INT NOT NULL IDENTITY(1,1),
    [merek_id] INT NOT NULL,
    [nama] NVARCHAR(60) NOT NULL,
    [aktif] BIT NOT NULL CONSTRAINT [ModelBarang_aktif_df] DEFAULT 1,
    CONSTRAINT [ModelBarang_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [ModelBarang_merek_id_nama_key] UNIQUE NONCLUSTERED ([merek_id],[nama])
);

-- CreateTable
CREATE TABLE [dbo].[VarianBarang] (
    [id] INT NOT NULL IDENTITY(1,1),
    [model_id] INT NOT NULL,
    [nama] NVARCHAR(60) NOT NULL,
    [aktif] BIT NOT NULL CONSTRAINT [VarianBarang_aktif_df] DEFAULT 1,
    CONSTRAINT [VarianBarang_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [VarianBarang_model_id_nama_key] UNIQUE NONCLUSTERED ([model_id],[nama])
);

-- CreateTable
CREATE TABLE [dbo].[NilaiAcuanModel] (
    [id] INT NOT NULL IDENTITY(1,1),
    [model_id] INT NOT NULL,
    [varian_id] INT,
    [tahun] SMALLINT NOT NULL,
    [nilai_acuan] BIGINT NOT NULL,
    [status_terima] VARCHAR(14) NOT NULL,
    [sumber_harga] NVARCHAR(150),
    [ditinjau_pada] DATE,
    [aktif] BIT NOT NULL CONSTRAINT [NilaiAcuanModel_aktif_df] DEFAULT 1,
    [dibuat_pada] DATETIME2 NOT NULL CONSTRAINT [NilaiAcuanModel_dibuat_pada_df] DEFAULT CURRENT_TIMESTAMP,
    [diubah_pada] DATETIME2 NOT NULL CONSTRAINT [NilaiAcuanModel_diubah_pada_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [NilaiAcuanModel_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [NilaiAcuanModel_model_id_varian_id_tahun_key] UNIQUE NONCLUSTERED ([model_id],[varian_id],[tahun])
);

-- CreateTable
CREATE TABLE [dbo].[RiwayatNilaiAcuan] (
    [id] INT NOT NULL IDENTITY(1,1),
    [entitas] VARCHAR(12) NOT NULL,
    [entitas_id] INT NOT NULL,
    [nilai_lama] BIGINT NOT NULL,
    [nilai_baru] BIGINT NOT NULL,
    [alasan] NVARCHAR(200) NOT NULL,
    [diubah_oleh] INT NOT NULL,
    [diubah_pada] DATETIME2 NOT NULL CONSTRAINT [RiwayatNilaiAcuan_diubah_pada_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [RiwayatNilaiAcuan_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[PengajuanGadai] (
    [id] INT NOT NULL IDENTITY(1,1),
    [kode] VARCHAR(20) NOT NULL,
    [anggota_id] INT NOT NULL,
    [jenis_barang_id] INT NOT NULL,
    [merek_id] INT NOT NULL,
    [model_id] INT,
    [varian_id] INT,
    [nilai_acuan_model_id] INT,
    [status_terima_snap] VARCHAR(14) NOT NULL,
    [tahun_barang] SMALLINT,
    [jumlah] DECIMAL(9,1) NOT NULL,
    [deskripsi] NVARCHAR(500) NOT NULL,
    [nama_barang_snap] NVARCHAR(100) NOT NULL,
    [nilai_acuan_snap] BIGINT NOT NULL,
    [persen_snap] DECIMAL(5,2) NOT NULL,
    [sumber_acuan] VARCHAR(16) NOT NULL,
    [estimasi_taksiran] BIGINT NOT NULL,
    [pinjaman_maks] BIGINT NOT NULL,
    [pinjaman_min] BIGINT NOT NULL,
    [pinjaman_diminta] BIGINT NOT NULL,
    [estimasi_bunga] BIGINT NOT NULL,
    [setuju_ketentuan] BIT NOT NULL,
    [status] VARCHAR(12) NOT NULL,
    [diajukan_pada] DATETIME2 NOT NULL CONSTRAINT [PengajuanGadai_diajukan_pada_df] DEFAULT CURRENT_TIMESTAMP,
    [diterima_pada] DATETIME2,
    [batas_kedatangan] DATETIME2,
    [ditinjau_oleh] INT,
    [ditinjau_pada] DATETIME2,
    [alasan_tolak] NVARCHAR(200),
    [tahap_tolak] VARCHAR(12),
    [sumber_data] VARCHAR(10) NOT NULL CONSTRAINT [PengajuanGadai_sumber_data_df] DEFAULT 'sintetis',
    CONSTRAINT [PengajuanGadai_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [PengajuanGadai_kode_key] UNIQUE NONCLUSTERED ([kode])
);

-- CreateTable
CREATE TABLE [dbo].[TransaksiGadai] (
    [id] INT NOT NULL IDENTITY(1,1),
    [kode] VARCHAR(20) NOT NULL,
    [pengajuan_id] INT NOT NULL,
    [anggota_id] INT NOT NULL,
    [jenis_barang_id] INT NOT NULL,
    [merek_id] INT NOT NULL,
    [model_id] INT,
    [varian_id] INT,
    [jumlah] DECIMAL(9,1) NOT NULL,
    [deskripsi] NVARCHAR(500) NOT NULL,
    [nama_barang_snap] NVARCHAR(100) NOT NULL,
    [nilai_acuan_snap] BIGINT NOT NULL,
    [persen_snap] DECIMAL(5,2) NOT NULL,
    [sumber_acuan] VARCHAR(16) NOT NULL,
    [estimasi_taksiran] BIGINT NOT NULL,
    [pinjaman_maks_acuan] BIGINT NOT NULL,
    [pinjaman_diminta] BIGINT NOT NULL,
    [grade_kondisi] CHAR(1) NOT NULL,
    [faktor_grade_snap] DECIMAL(5,2) NOT NULL,
    [pinjaman_disarankan] BIGINT NOT NULL,
    [pinjaman_disetujui] BIGINT NOT NULL,
    [bunga_persen] DECIMAL(4,2) NOT NULL,
    [bunga_per_bulan] BIGINT NOT NULL,
    [tanggal_gadai] DATETIME2 NOT NULL,
    [jatuh_tempo] DATE NOT NULL,
    [lokasi_barang] NVARCHAR(30) NOT NULL,
    [status] VARCHAR(12) NOT NULL,
    [kode_verifikasi] CHAR(6) NOT NULL,
    [tanggal_tebus] DATETIME2,
    [metode_tebus] VARCHAR(8),
    [pokok_tebus] BIGINT,
    [bunga_tebus] BIGINT,
    [tanggal_lelang] DATETIME2,
    [hasil_lelang] BIGINT,
    [dibuat_oleh] INT NOT NULL,
    [sumber_data] VARCHAR(10) NOT NULL CONSTRAINT [TransaksiGadai_sumber_data_df] DEFAULT 'sintetis',
    CONSTRAINT [TransaksiGadai_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [TransaksiGadai_kode_key] UNIQUE NONCLUSTERED ([kode]),
    CONSTRAINT [TransaksiGadai_pengajuan_id_key] UNIQUE NONCLUSTERED ([pengajuan_id])
);

-- CreateTable
CREATE TABLE [dbo].[RekeningKoperasi] (
    [id] INT NOT NULL IDENTITY(1,1),
    [nama_bank] NVARCHAR(50) NOT NULL,
    [nomor_rekening] VARCHAR(20) NOT NULL,
    [atas_nama] NVARCHAR(100) NOT NULL,
    [aktif] BIT NOT NULL CONSTRAINT [RekeningKoperasi_aktif_df] DEFAULT 1,
    [dibuat_pada] DATETIME2 NOT NULL CONSTRAINT [RekeningKoperasi_dibuat_pada_df] DEFAULT CURRENT_TIMESTAMP,
    [diubah_pada] DATETIME2 NOT NULL CONSTRAINT [RekeningKoperasi_diubah_pada_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [RekeningKoperasi_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [RekeningKoperasi_nama_bank_nomor_rekening_key] UNIQUE NONCLUSTERED ([nama_bank],[nomor_rekening])
);

-- CreateTable
CREATE TABLE [dbo].[BuktiPembayaran] (
    [id] INT NOT NULL IDENTITY(1,1),
    [kode] VARCHAR(20) NOT NULL,
    [transaksi_id] INT NOT NULL,
    [rekening_tujuan_id] INT NOT NULL,
    [berkas_id] INT NOT NULL,
    [jenis] VARCHAR(6) NOT NULL,
    [jumlah_bulan] TINYINT,
    [bulan_dari] TINYINT,
    [bulan_sampai] TINYINT,
    [nominal_tagihan_snap] BIGINT NOT NULL,
    [nominal_transfer] BIGINT NOT NULL,
    [tanggal_transfer] DATE NOT NULL,
    [catatan] NVARCHAR(200),
    [status] VARCHAR(9) NOT NULL,
    [alasan_tolak] NVARCHAR(200),
    [diverifikasi_oleh] INT,
    [diverifikasi_pada] DATETIME2,
    [dibuat_pada] DATETIME2 NOT NULL CONSTRAINT [BuktiPembayaran_dibuat_pada_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [BuktiPembayaran_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [BuktiPembayaran_kode_key] UNIQUE NONCLUSTERED ([kode])
);

-- CreateTable
CREATE TABLE [dbo].[PembayaranBunga] (
    [id] INT NOT NULL IDENTITY(1,1),
    [transaksi_id] INT NOT NULL,
    [bukti_id] INT,
    [kode_kuitansi] VARCHAR(20) NOT NULL,
    [tanggal_bayar] DATETIME2 NOT NULL,
    [bulan_dari] TINYINT NOT NULL,
    [bulan_sampai] TINYINT NOT NULL,
    [nominal] BIGINT NOT NULL,
    [metode] VARCHAR(8) NOT NULL,
    [status] VARCHAR(6) NOT NULL,
    [alasan_batal] NVARCHAR(200),
    [dicatat_oleh] INT NOT NULL,
    CONSTRAINT [PembayaranBunga_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [PembayaranBunga_bukti_id_key] UNIQUE NONCLUSTERED ([bukti_id]),
    CONSTRAINT [PembayaranBunga_kode_kuitansi_key] UNIQUE NONCLUSTERED ([kode_kuitansi])
);

-- CreateTable
CREATE TABLE [dbo].[PrediksiTunggakan] (
    [id] INT NOT NULL IDENTITY(1,1),
    [transaksi_id] INT NOT NULL,
    [periode] DATE NOT NULL,
    [jatuh_tempo_target] DATE NOT NULL,
    [probabilitas_menunggak] DECIMAL(4,3) NOT NULL,
    [label_risiko] VARCHAR(6) NOT NULL,
    [alasan] NVARCHAR(200) NOT NULL,
    [hasil_aktual] BIT,
    [versi_model] VARCHAR(20) NOT NULL,
    [dibuat_pada] DATETIME2 NOT NULL CONSTRAINT [PrediksiTunggakan_dibuat_pada_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [PrediksiTunggakan_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [PrediksiTunggakan_transaksi_id_periode_key] UNIQUE NONCLUSTERED ([transaksi_id],[periode])
);

-- CreateTable
CREATE TABLE [dbo].[PercakapanAsisten] (
    [id] INT NOT NULL IDENTITY(1,1),
    [sesi_id] UNIQUEIDENTIFIER NOT NULL,
    [anggota_id] INT NOT NULL,
    [pertanyaan] NVARCHAR(max) NOT NULL,
    [jawaban] NVARCHAR(max) NOT NULL,
    [intent] VARCHAR(20) NOT NULL,
    [keyakinan] DECIMAL(4,3) NOT NULL,
    [sumber] NVARCHAR(max) NOT NULL,
    [status] VARCHAR(8) NOT NULL,
    [sentimen] VARCHAR(8),
    [latensi_ms] INT NOT NULL,
    [dibuat_pada] DATETIME2 NOT NULL CONSTRAINT [PercakapanAsisten_dibuat_pada_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [PercakapanAsisten_pkey] PRIMARY KEY CLUSTERED ([id])
);

-- CreateTable
CREATE TABLE [dbo].[Eskalasi] (
    [id] INT NOT NULL IDENTITY(1,1),
    [percakapan_id] INT NOT NULL,
    [ringkasan] NVARCHAR(300) NOT NULL,
    [status] VARCHAR(16) NOT NULL,
    [ditangani_oleh] INT,
    [ditangani_pada] DATETIME2,
    CONSTRAINT [Eskalasi_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [Eskalasi_percakapan_id_key] UNIQUE NONCLUSTERED ([percakapan_id])
);

-- AddForeignKey
ALTER TABLE [dbo].[Anggota] ADD CONSTRAINT [Anggota_pengguna_id_fkey] FOREIGN KEY ([pengguna_id]) REFERENCES [dbo].[Pengguna]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Anggota] ADD CONSTRAINT [Anggota_diverifikasi_oleh_fkey] FOREIGN KEY ([diverifikasi_oleh]) REFERENCES [dbo].[Pengguna]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Anggota] ADD CONSTRAINT [Anggota_ktp_berkas_id_fkey] FOREIGN KEY ([ktp_berkas_id]) REFERENCES [dbo].[Berkas]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Notifikasi] ADD CONSTRAINT [Notifikasi_pengguna_id_fkey] FOREIGN KEY ([pengguna_id]) REFERENCES [dbo].[Pengguna]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[JejakAudit] ADD CONSTRAINT [JejakAudit_pelaku_id_fkey] FOREIGN KEY ([pelaku_id]) REFERENCES [dbo].[Pengguna]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[ParameterGadai] ADD CONSTRAINT [ParameterGadai_diubah_oleh_fkey] FOREIGN KEY ([diubah_oleh]) REFERENCES [dbo].[Pengguna]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[MerekBarang] ADD CONSTRAINT [MerekBarang_jenis_barang_id_fkey] FOREIGN KEY ([jenis_barang_id]) REFERENCES [dbo].[JenisBarang]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[ModelBarang] ADD CONSTRAINT [ModelBarang_merek_id_fkey] FOREIGN KEY ([merek_id]) REFERENCES [dbo].[MerekBarang]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[VarianBarang] ADD CONSTRAINT [VarianBarang_model_id_fkey] FOREIGN KEY ([model_id]) REFERENCES [dbo].[ModelBarang]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[NilaiAcuanModel] ADD CONSTRAINT [NilaiAcuanModel_model_id_fkey] FOREIGN KEY ([model_id]) REFERENCES [dbo].[ModelBarang]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[NilaiAcuanModel] ADD CONSTRAINT [NilaiAcuanModel_varian_id_fkey] FOREIGN KEY ([varian_id]) REFERENCES [dbo].[VarianBarang]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[RiwayatNilaiAcuan] ADD CONSTRAINT [RiwayatNilaiAcuan_diubah_oleh_fkey] FOREIGN KEY ([diubah_oleh]) REFERENCES [dbo].[Pengguna]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[PengajuanGadai] ADD CONSTRAINT [PengajuanGadai_anggota_id_fkey] FOREIGN KEY ([anggota_id]) REFERENCES [dbo].[Anggota]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[PengajuanGadai] ADD CONSTRAINT [PengajuanGadai_jenis_barang_id_fkey] FOREIGN KEY ([jenis_barang_id]) REFERENCES [dbo].[JenisBarang]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[PengajuanGadai] ADD CONSTRAINT [PengajuanGadai_merek_id_fkey] FOREIGN KEY ([merek_id]) REFERENCES [dbo].[MerekBarang]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[PengajuanGadai] ADD CONSTRAINT [PengajuanGadai_model_id_fkey] FOREIGN KEY ([model_id]) REFERENCES [dbo].[ModelBarang]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[PengajuanGadai] ADD CONSTRAINT [PengajuanGadai_varian_id_fkey] FOREIGN KEY ([varian_id]) REFERENCES [dbo].[VarianBarang]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[PengajuanGadai] ADD CONSTRAINT [PengajuanGadai_nilai_acuan_model_id_fkey] FOREIGN KEY ([nilai_acuan_model_id]) REFERENCES [dbo].[NilaiAcuanModel]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[PengajuanGadai] ADD CONSTRAINT [PengajuanGadai_ditinjau_oleh_fkey] FOREIGN KEY ([ditinjau_oleh]) REFERENCES [dbo].[Pengguna]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[TransaksiGadai] ADD CONSTRAINT [TransaksiGadai_pengajuan_id_fkey] FOREIGN KEY ([pengajuan_id]) REFERENCES [dbo].[PengajuanGadai]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[TransaksiGadai] ADD CONSTRAINT [TransaksiGadai_anggota_id_fkey] FOREIGN KEY ([anggota_id]) REFERENCES [dbo].[Anggota]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[TransaksiGadai] ADD CONSTRAINT [TransaksiGadai_dibuat_oleh_fkey] FOREIGN KEY ([dibuat_oleh]) REFERENCES [dbo].[Pengguna]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[BuktiPembayaran] ADD CONSTRAINT [BuktiPembayaran_transaksi_id_fkey] FOREIGN KEY ([transaksi_id]) REFERENCES [dbo].[TransaksiGadai]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[BuktiPembayaran] ADD CONSTRAINT [BuktiPembayaran_rekening_tujuan_id_fkey] FOREIGN KEY ([rekening_tujuan_id]) REFERENCES [dbo].[RekeningKoperasi]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[BuktiPembayaran] ADD CONSTRAINT [BuktiPembayaran_berkas_id_fkey] FOREIGN KEY ([berkas_id]) REFERENCES [dbo].[Berkas]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[BuktiPembayaran] ADD CONSTRAINT [BuktiPembayaran_diverifikasi_oleh_fkey] FOREIGN KEY ([diverifikasi_oleh]) REFERENCES [dbo].[Pengguna]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[PembayaranBunga] ADD CONSTRAINT [PembayaranBunga_transaksi_id_fkey] FOREIGN KEY ([transaksi_id]) REFERENCES [dbo].[TransaksiGadai]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[PembayaranBunga] ADD CONSTRAINT [PembayaranBunga_bukti_id_fkey] FOREIGN KEY ([bukti_id]) REFERENCES [dbo].[BuktiPembayaran]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[PembayaranBunga] ADD CONSTRAINT [PembayaranBunga_dicatat_oleh_fkey] FOREIGN KEY ([dicatat_oleh]) REFERENCES [dbo].[Pengguna]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[PrediksiTunggakan] ADD CONSTRAINT [PrediksiTunggakan_transaksi_id_fkey] FOREIGN KEY ([transaksi_id]) REFERENCES [dbo].[TransaksiGadai]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[PercakapanAsisten] ADD CONSTRAINT [PercakapanAsisten_anggota_id_fkey] FOREIGN KEY ([anggota_id]) REFERENCES [dbo].[Anggota]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Eskalasi] ADD CONSTRAINT [Eskalasi_percakapan_id_fkey] FOREIGN KEY ([percakapan_id]) REFERENCES [dbo].[PercakapanAsisten]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE [dbo].[Eskalasi] ADD CONSTRAINT [Eskalasi_ditangani_oleh_fkey] FOREIGN KEY ([ditangani_oleh]) REFERENCES [dbo].[Pengguna]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
