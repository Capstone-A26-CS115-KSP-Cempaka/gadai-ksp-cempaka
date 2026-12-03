-- Pembayaran & Tebus (alur baru Pengurus): isi bukti untuk dicocokkan, konfirmasi mutasi,
-- bukti dari loket, kuitansi penebusan yang bisa dibatalkan, dan Idempotency-Key aksi simpan.
BEGIN TRY

BEGIN TRAN;

ALTER TABLE [dbo].[BuktiPembayaran] ADD [jam_mutasi] CHAR(5),
[mutasi_dikonfirmasi] BIT NOT NULL CONSTRAINT [BuktiPembayaran_mutasi_dikonfirmasi_df] DEFAULT 0,
[nama_pengirim] NVARCHAR(100),
[no_referensi] VARCHAR(40),
[sumber] VARCHAR(7) NOT NULL CONSTRAINT [BuktiPembayaran_sumber_df] DEFAULT 'anggota';

ALTER TABLE [dbo].[PembayaranBunga] ADD [dicatat_pada] DATETIME2 NOT NULL CONSTRAINT [PembayaranBunga_dicatat_pada_df] DEFAULT CURRENT_TIMESTAMP;
-- Data lama: anggap dicatat pada tanggal bayarnya (pembatalan hanya di hari yang sama).
EXEC('UPDATE [dbo].[PembayaranBunga] SET [dicatat_pada] = [tanggal_bayar];');

CREATE TABLE [dbo].[Penebusan] (
    [id] INT NOT NULL IDENTITY(1,1),
    [transaksi_id] INT NOT NULL,
    [bukti_id] INT,
    [kode_kuitansi] VARCHAR(20) NOT NULL,
    [tanggal_tebus] DATETIME2 NOT NULL,
    [pokok] BIGINT NOT NULL,
    [bunga] BIGINT NOT NULL,
    [metode] VARCHAR(8) NOT NULL,
    [status] VARCHAR(6) NOT NULL,
    [alasan_batal] NVARCHAR(200),
    [dicatat_oleh] INT NOT NULL,
    [dicatat_pada] DATETIME2 NOT NULL CONSTRAINT [Penebusan_dicatat_pada_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [Penebusan_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [Penebusan_kode_kuitansi_key] UNIQUE NONCLUSTERED ([kode_kuitansi]),
    CONSTRAINT [CK_Penebusan_metode] CHECK ([metode] IN ('tunai', 'transfer')),
    CONSTRAINT [CK_Penebusan_status] CHECK ([status] IN ('valid', 'batal')),
    CONSTRAINT [CK_Penebusan_alasan_batal] CHECK ([status] <> 'batal' OR [alasan_batal] IS NOT NULL),
    CONSTRAINT [CK_Penebusan_nominal] CHECK ([pokok] > 0 AND [bunga] >= 0)
);

CREATE TABLE [dbo].[KunciIdempoten] (
    [kunci] VARCHAR(64) NOT NULL,
    [pengguna_id] INT NOT NULL,
    [rute] VARCHAR(120) NOT NULL,
    [status_http] SMALLINT,
    [respons] NVARCHAR(max),
    [dibuat_pada] DATETIME2 NOT NULL CONSTRAINT [KunciIdempoten_dibuat_pada_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [KunciIdempoten_pkey] PRIMARY KEY CLUSTERED ([kunci])
);

-- EXEC: kolom baru belum dikenal saat batch ini dikompilasi.
EXEC('ALTER TABLE [dbo].[BuktiPembayaran] ADD CONSTRAINT [CK_BuktiPembayaran_sumber] CHECK ([sumber] IN (''anggota'', ''loket''));');

EXEC('CREATE NONCLUSTERED INDEX [BuktiPembayaran_nominal_transfer_tanggal_transfer_no_referensi_idx] ON [dbo].[BuktiPembayaran]([nominal_transfer], [tanggal_transfer], [no_referensi]);');
CREATE NONCLUSTERED INDEX [Penebusan_transaksi_id_idx] ON [dbo].[Penebusan]([transaksi_id]);
CREATE NONCLUSTERED INDEX [Penebusan_dicatat_pada_idx] ON [dbo].[Penebusan]([dicatat_pada]);
-- UNIQUE yang boleh NULL (tebus tunai tidak punya bukti).
CREATE UNIQUE NONCLUSTERED INDEX [Penebusan_bukti_id_key] ON [dbo].[Penebusan]([bukti_id]) WHERE [bukti_id] IS NOT NULL;

ALTER TABLE [dbo].[Penebusan] ADD CONSTRAINT [Penebusan_transaksi_id_fkey] FOREIGN KEY ([transaksi_id]) REFERENCES [dbo].[TransaksiGadai]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE [dbo].[Penebusan] ADD CONSTRAINT [Penebusan_bukti_id_fkey] FOREIGN KEY ([bukti_id]) REFERENCES [dbo].[BuktiPembayaran]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE [dbo].[Penebusan] ADD CONSTRAINT [Penebusan_dicatat_oleh_fkey] FOREIGN KEY ([dicatat_oleh]) REFERENCES [dbo].[Pengguna]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE [dbo].[KunciIdempoten] ADD CONSTRAINT [KunciIdempoten_pengguna_id_fkey] FOREIGN KEY ([pengguna_id]) REFERENCES [dbo].[Pengguna]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
