-- Pesan Anggota: Eskalasi menjadi sesi obrolan anggota ↔ pengurus (jam kerja, maks 2 jam) + tabel pesan.
-- Keluhan lama: 'baru' → 'kedaluwarsa' (belum pernah ada obrolan), 'ditindaklanjuti' → 'selesai'.
BEGIN TRY

BEGIN TRAN;

ALTER TABLE [dbo].[Eskalasi] DROP CONSTRAINT [CK_Eskalasi_status];
ALTER TABLE [dbo].[Eskalasi] DROP CONSTRAINT [Eskalasi_percakapan_id_key];
ALTER TABLE [dbo].[Eskalasi] ALTER COLUMN [percakapan_id] INT NULL;
ALTER TABLE [dbo].[Eskalasi] ADD [anggota_id] INT NULL,
[berakhir_pada] DATETIME2 NULL,
[dibuka_pada] DATETIME2 NOT NULL CONSTRAINT [Eskalasi_dibuka_pada_df] DEFAULT CURRENT_TIMESTAMP;

EXEC('
UPDATE e SET
  e.anggota_id = p.anggota_id,
  e.dibuka_pada = p.dibuat_pada,
  e.berakhir_pada = COALESCE(e.ditangani_pada, p.dibuat_pada),
  e.status = CASE e.status WHEN ''ditindaklanjuti'' THEN ''selesai'' ELSE ''kedaluwarsa'' END
FROM [dbo].[Eskalasi] e
JOIN [dbo].[PercakapanAsisten] p ON p.id = e.percakapan_id;
');

ALTER TABLE [dbo].[Eskalasi] ALTER COLUMN [anggota_id] INT NOT NULL;
ALTER TABLE [dbo].[Eskalasi] ALTER COLUMN [berakhir_pada] DATETIME2 NOT NULL;
ALTER TABLE [dbo].[Eskalasi] ADD CONSTRAINT [CK_Eskalasi_status] CHECK ([status] IN ('menunggu', 'aktif', 'selesai', 'kedaluwarsa'));

CREATE TABLE [dbo].[PesanEskalasi] (
    [id] INT NOT NULL IDENTITY(1,1),
    [eskalasi_id] INT NOT NULL,
    [pengirim_id] INT NOT NULL,
    [dari] VARCHAR(8) NOT NULL,
    [isi] NVARCHAR(1000) NOT NULL,
    [dibuat_pada] DATETIME2 NOT NULL CONSTRAINT [PesanEskalasi_dibuat_pada_df] DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT [PesanEskalasi_pkey] PRIMARY KEY CLUSTERED ([id]),
    CONSTRAINT [CK_PesanEskalasi_dari] CHECK ([dari] IN ('anggota', 'pengurus'))
);

CREATE NONCLUSTERED INDEX [PesanEskalasi_eskalasi_id_dibuat_pada_idx] ON [dbo].[PesanEskalasi]([eskalasi_id], [dibuat_pada]);
CREATE NONCLUSTERED INDEX [Eskalasi_anggota_id_status_idx] ON [dbo].[Eskalasi]([anggota_id], [status]);
CREATE NONCLUSTERED INDEX [Eskalasi_percakapan_id_idx] ON [dbo].[Eskalasi]([percakapan_id]);
-- Satu sesi terbuka per anggota: dua klik bersamaan tidak membuka dua sesi.
CREATE UNIQUE NONCLUSTERED INDEX [UQ_Eskalasi_anggota_terbuka] ON [dbo].[Eskalasi]([anggota_id]) WHERE [status] IN ('menunggu', 'aktif');

ALTER TABLE [dbo].[Eskalasi] ADD CONSTRAINT [Eskalasi_anggota_id_fkey] FOREIGN KEY ([anggota_id]) REFERENCES [dbo].[Anggota]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE [dbo].[PesanEskalasi] ADD CONSTRAINT [PesanEskalasi_eskalasi_id_fkey] FOREIGN KEY ([eskalasi_id]) REFERENCES [dbo].[Eskalasi]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE [dbo].[PesanEskalasi] ADD CONSTRAINT [PesanEskalasi_pengirim_id_fkey] FOREIGN KEY ([pengirim_id]) REFERENCES [dbo].[Pengguna]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
