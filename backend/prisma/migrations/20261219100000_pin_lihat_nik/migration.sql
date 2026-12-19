-- PIN 6 digit untuk membuka NIK lengkap di Profil anggota.
-- nik_terenkripsi: NIK AES-256-GCM ([iv 12][tag 16][data 16] = 44 byte), NULL untuk anggota lama.
-- pin_hash: bcrypt PIN, NULL untuk anggota lama (PIN diatur di kantor).
-- pin_gagal / pin_terkunci_sampai: kunci 15 menit setelah 3 kali PIN salah.
BEGIN TRY

BEGIN TRAN;

ALTER TABLE [dbo].[Anggota] ADD [nik_terenkripsi] VARBINARY(64),
    [pin_hash] NVARCHAR(100),
    [pin_gagal] TINYINT NOT NULL CONSTRAINT [Anggota_pin_gagal_df] DEFAULT 0,
    [pin_terkunci_sampai] DATETIME2;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
