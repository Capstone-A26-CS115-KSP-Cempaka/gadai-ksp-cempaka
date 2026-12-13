-- Gabungan tiga perubahan di branch fitur/model-prediksi (sebelumnya tiga migrasi terpisah).
--
-- A. sumber_data. Lihat dashboard/data/kamus_data.md.
--    'historis' = data historis KSP Cempaka (data asli yang telah disesuaikan untuk menjaga
--                 kerahasiaan anggota dan keuangan koperasi). Isi lama 'sintetis' diganti 'historis'.
--    'sintetis' = data buatan seeder pengisi kekosongan (npm run db:seed:sintetis) dari akhir data
--                 historis sampai hari seeder dijalankan.
--    'asli'     = dicatat lewat aplikasi.
--
-- B. Lelang dua langkah: barang yang melewati batas lelang dimasukkan ke lelang dulu
--    (status 'dilelang', tanggal_masuk_lelang terisi), lalu ditandai 'terjual' saat laku
--    (tanggal_lelang & hasil_lelang terisi). Data lama berstatus 'dilelang' sudah laku → 'terjual'.
BEGIN TRY

BEGIN TRAN;

-- A1. lepas aturan dan nilai bawaan sumber_data lama
ALTER TABLE [dbo].[Anggota] DROP CONSTRAINT [CK_Anggota_sumber_data];
ALTER TABLE [dbo].[PengajuanGadai] DROP CONSTRAINT [CK_PengajuanGadai_sumber_data];
ALTER TABLE [dbo].[TransaksiGadai] DROP CONSTRAINT [CK_TransaksiGadai_sumber_data];
ALTER TABLE [dbo].[Anggota] DROP CONSTRAINT [Anggota_sumber_data_df];
ALTER TABLE [dbo].[PengajuanGadai] DROP CONSTRAINT [PengajuanGadai_sumber_data_df];
ALTER TABLE [dbo].[TransaksiGadai] DROP CONSTRAINT [TransaksiGadai_sumber_data_df];

-- A2. isi lama 'sintetis' adalah data historis
UPDATE [dbo].[Anggota] SET [sumber_data] = 'historis' WHERE [sumber_data] = 'sintetis';
UPDATE [dbo].[PengajuanGadai] SET [sumber_data] = 'historis' WHERE [sumber_data] = 'sintetis';
UPDATE [dbo].[TransaksiGadai] SET [sumber_data] = 'historis' WHERE [sumber_data] = 'sintetis';

-- A3. pasang aturan dan nilai bawaan baru
ALTER TABLE [dbo].[Anggota] ADD CONSTRAINT [CK_Anggota_sumber_data] CHECK ([sumber_data] IN ('asli', 'historis', 'sintetis'));
ALTER TABLE [dbo].[PengajuanGadai] ADD CONSTRAINT [CK_PengajuanGadai_sumber_data] CHECK ([sumber_data] IN ('asli', 'historis', 'sintetis'));
ALTER TABLE [dbo].[TransaksiGadai] ADD CONSTRAINT [CK_TransaksiGadai_sumber_data] CHECK ([sumber_data] IN ('asli', 'historis', 'sintetis'));
ALTER TABLE [dbo].[Anggota] ADD CONSTRAINT [Anggota_sumber_data_df] DEFAULT 'historis' FOR [sumber_data];
ALTER TABLE [dbo].[PengajuanGadai] ADD CONSTRAINT [PengajuanGadai_sumber_data_df] DEFAULT 'historis' FOR [sumber_data];
ALTER TABLE [dbo].[TransaksiGadai] ADD CONSTRAINT [TransaksiGadai_sumber_data_df] DEFAULT 'historis' FOR [sumber_data];

-- B1. kolom baru
ALTER TABLE [dbo].[TransaksiGadai] ADD [tanggal_masuk_lelang] DATETIME2;

-- B2. lepas aturan status & lelang lama
ALTER TABLE [dbo].[TransaksiGadai] DROP CONSTRAINT [CK_TransaksiGadai_status];
ALTER TABLE [dbo].[TransaksiGadai] DROP CONSTRAINT [CK_TransaksiGadai_lelang];

-- B3. data lama yang sudah laku
UPDATE [dbo].[TransaksiGadai] SET [status] = 'terjual' WHERE [status] = 'dilelang';

-- B4. pasang aturan baru (EXEC: kolom baru belum dikenal saat batch dikompilasi)
ALTER TABLE [dbo].[TransaksiGadai] ADD CONSTRAINT [CK_TransaksiGadai_status] CHECK ([status] IN ('gadai_aktif', 'ditebus', 'dilelang', 'terjual'));
EXEC('ALTER TABLE [dbo].[TransaksiGadai] ADD CONSTRAINT [CK_TransaksiGadai_lelang] CHECK (
    ([status] = ''terjual'' AND [tanggal_lelang] > [jatuh_tempo] AND [hasil_lelang] > 0
        AND ([tanggal_masuk_lelang] IS NULL OR [tanggal_lelang] >= [tanggal_masuk_lelang]))
    OR ([status] = ''dilelang'' AND [tanggal_masuk_lelang] IS NOT NULL
        AND [tanggal_lelang] IS NULL AND [hasil_lelang] IS NULL)
    OR ([status] IN (''gadai_aktif'', ''ditebus'') AND [tanggal_masuk_lelang] IS NULL
        AND [tanggal_lelang] IS NULL AND [hasil_lelang] IS NULL)
);');

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
