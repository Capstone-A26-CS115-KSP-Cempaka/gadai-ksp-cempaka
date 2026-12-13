-- Nilai sumber_data 'sintetis' dipakai lagi dengan arti baru: data buatan seeder pengisi kekosongan
-- (npm run db:seed:sintetis) dari akhir data historis sampai hari seeder dijalankan. Baris historis
-- dan asli tidak diubah. Lihat dashboard/data/kamus_data.md.
BEGIN TRY

BEGIN TRAN;

ALTER TABLE [dbo].[Anggota] DROP CONSTRAINT [CK_Anggota_sumber_data];
ALTER TABLE [dbo].[PengajuanGadai] DROP CONSTRAINT [CK_PengajuanGadai_sumber_data];
ALTER TABLE [dbo].[TransaksiGadai] DROP CONSTRAINT [CK_TransaksiGadai_sumber_data];

ALTER TABLE [dbo].[Anggota] ADD CONSTRAINT [CK_Anggota_sumber_data] CHECK ([sumber_data] IN ('asli', 'historis', 'sintetis'));
ALTER TABLE [dbo].[PengajuanGadai] ADD CONSTRAINT [CK_PengajuanGadai_sumber_data] CHECK ([sumber_data] IN ('asli', 'historis', 'sintetis'));
ALTER TABLE [dbo].[TransaksiGadai] ADD CONSTRAINT [CK_TransaksiGadai_sumber_data] CHECK ([sumber_data] IN ('asli', 'historis', 'sintetis'));

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
