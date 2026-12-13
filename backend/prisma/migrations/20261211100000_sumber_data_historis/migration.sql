-- Nilai sumber_data 'sintetis' diganti 'historis'. Baris ini adalah data historis KSP Cempaka
-- (data asli yang telah disesuaikan untuk menjaga kerahasiaan anggota dan keuangan koperasi),
-- bukan data buatan. 'asli' tetap berarti dicatat lewat aplikasi. Lihat dashboard/data/kamus_data.md.
BEGIN TRY

BEGIN TRAN;

-- 1. lepas aturan dan nilai bawaan lama
ALTER TABLE [dbo].[Anggota] DROP CONSTRAINT [CK_Anggota_sumber_data];
ALTER TABLE [dbo].[PengajuanGadai] DROP CONSTRAINT [CK_PengajuanGadai_sumber_data];
ALTER TABLE [dbo].[TransaksiGadai] DROP CONSTRAINT [CK_TransaksiGadai_sumber_data];
ALTER TABLE [dbo].[Anggota] DROP CONSTRAINT [Anggota_sumber_data_df];
ALTER TABLE [dbo].[PengajuanGadai] DROP CONSTRAINT [PengajuanGadai_sumber_data_df];
ALTER TABLE [dbo].[TransaksiGadai] DROP CONSTRAINT [TransaksiGadai_sumber_data_df];

-- 2. ganti isi yang sudah ada
UPDATE [dbo].[Anggota] SET [sumber_data] = 'historis' WHERE [sumber_data] = 'sintetis';
UPDATE [dbo].[PengajuanGadai] SET [sumber_data] = 'historis' WHERE [sumber_data] = 'sintetis';
UPDATE [dbo].[TransaksiGadai] SET [sumber_data] = 'historis' WHERE [sumber_data] = 'sintetis';

-- 3. pasang lagi aturan dan nilai bawaan dengan nilai baru
ALTER TABLE [dbo].[Anggota] ADD CONSTRAINT [CK_Anggota_sumber_data] CHECK ([sumber_data] IN ('asli', 'historis'));
ALTER TABLE [dbo].[PengajuanGadai] ADD CONSTRAINT [CK_PengajuanGadai_sumber_data] CHECK ([sumber_data] IN ('asli', 'historis'));
ALTER TABLE [dbo].[TransaksiGadai] ADD CONSTRAINT [CK_TransaksiGadai_sumber_data] CHECK ([sumber_data] IN ('asli', 'historis'));
ALTER TABLE [dbo].[Anggota] ADD CONSTRAINT [Anggota_sumber_data_df] DEFAULT 'historis' FOR [sumber_data];
ALTER TABLE [dbo].[PengajuanGadai] ADD CONSTRAINT [PengajuanGadai_sumber_data_df] DEFAULT 'historis' FOR [sumber_data];
ALTER TABLE [dbo].[TransaksiGadai] ADD CONSTRAINT [TransaksiGadai_sumber_data_df] DEFAULT 'historis' FOR [sumber_data];

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
