-- Aturan tambahan yang tidak bisa dinyatakan di schema.prisma (dibuat oleh prisma/lengkapi-migrasi.mjs).
-- Sumber: Kamus Data PRD v2.3, kolom "Kunci / aturan".

BEGIN TRY

BEGIN TRAN;

-- 1. CHECK constraint
ALTER TABLE [dbo].[Pengguna] ADD CONSTRAINT [CK_Pengguna_peran] CHECK ([peran] IN ('anggota', 'pengurus', 'pemilik'));
ALTER TABLE [dbo].[Anggota] ADD CONSTRAINT [CK_Anggota_status_akun] CHECK ([status_akun] IN ('menunggu', 'aktif', 'ditolak', 'nonaktif'));
ALTER TABLE [dbo].[Anggota] ADD CONSTRAINT [CK_Anggota_sumber_data] CHECK ([sumber_data] IN ('asli', 'sintetis'));
ALTER TABLE [dbo].[Berkas] ADD CONSTRAINT [CK_Berkas_entitas] CHECK ([entitas] IN ('ktp', 'foto_barang', 'dokumen_pendukung', 'bukti_transfer'));
ALTER TABLE [dbo].[Berkas] ADD CONSTRAINT [CK_Berkas_mime] CHECK ([mime] IN ('image/jpeg', 'image/png', 'application/pdf'));
ALTER TABLE [dbo].[Berkas] ADD CONSTRAINT [CK_Berkas_ukuran] CHECK ([ukuran] > 0 AND [ukuran] <= 2097152);
ALTER TABLE [dbo].[JenisBarang] ADD CONSTRAINT [CK_JenisBarang_satuan] CHECK ([satuan] IN ('unit', 'gram'));
ALTER TABLE [dbo].[JenisBarang] ADD CONSTRAINT [CK_JenisBarang_persen_pinjaman_maks] CHECK ([persen_pinjaman_maks] > 0 AND [persen_pinjaman_maks] <= 100);
ALTER TABLE [dbo].[MerekBarang] ADD CONSTRAINT [CK_MerekBarang_nilai_acuan] CHECK ([nilai_acuan] > 0);
ALTER TABLE [dbo].[NilaiAcuanModel] ADD CONSTRAINT [CK_NilaiAcuanModel_tahun] CHECK ([tahun] >= 1990 AND [tahun] <= YEAR(GETUTCDATE()));
ALTER TABLE [dbo].[NilaiAcuanModel] ADD CONSTRAINT [CK_NilaiAcuanModel_nilai_acuan] CHECK ([nilai_acuan] > 0);
ALTER TABLE [dbo].[NilaiAcuanModel] ADD CONSTRAINT [CK_NilaiAcuanModel_status_terima] CHECK ([status_terima] IN ('diterima', 'perlu_dicek', 'tidak_diterima'));
ALTER TABLE [dbo].[RiwayatNilaiAcuan] ADD CONSTRAINT [CK_RiwayatNilaiAcuan_entitas] CHECK ([entitas] IN ('merek', 'model_tahun'));
ALTER TABLE [dbo].[PengajuanGadai] ADD CONSTRAINT [CK_PengajuanGadai_jumlah] CHECK ([jumlah] > 0);
ALTER TABLE [dbo].[PengajuanGadai] ADD CONSTRAINT [CK_PengajuanGadai_deskripsi] CHECK (LEN([deskripsi]) >= 10);
ALTER TABLE [dbo].[PengajuanGadai] ADD CONSTRAINT [CK_PengajuanGadai_sumber_acuan] CHECK ([sumber_acuan] IN ('tepat', 'tahun_terdekat', 'di_luar_tabel', 'merek'));
ALTER TABLE [dbo].[PengajuanGadai] ADD CONSTRAINT [CK_PengajuanGadai_pinjaman_diminta] CHECK ([pinjaman_diminta] >= [pinjaman_min] AND [pinjaman_diminta] <= [pinjaman_maks]);
ALTER TABLE [dbo].[PengajuanGadai] ADD CONSTRAINT [CK_PengajuanGadai_setuju_ketentuan] CHECK ([setuju_ketentuan] = 1);
ALTER TABLE [dbo].[PengajuanGadai] ADD CONSTRAINT [CK_PengajuanGadai_status] CHECK ([status] IN ('diajukan', 'diterima', 'ditolak', 'dibatalkan', 'kedaluwarsa', 'selesai'));
ALTER TABLE [dbo].[PengajuanGadai] ADD CONSTRAINT [CK_PengajuanGadai_tahap_tolak] CHECK ([tahap_tolak] IN ('review', 'peninjauan'));
ALTER TABLE [dbo].[PengajuanGadai] ADD CONSTRAINT [CK_PengajuanGadai_sumber_data] CHECK ([sumber_data] IN ('asli', 'sintetis'));
ALTER TABLE [dbo].[TransaksiGadai] ADD CONSTRAINT [CK_TransaksiGadai_grade_kondisi] CHECK ([grade_kondisi] IN ('A', 'B', 'C'));
ALTER TABLE [dbo].[TransaksiGadai] ADD CONSTRAINT [CK_TransaksiGadai_pinjaman_disetujui] CHECK ([pinjaman_disetujui] > 0);
ALTER TABLE [dbo].[TransaksiGadai] ADD CONSTRAINT [CK_TransaksiGadai_status] CHECK ([status] IN ('gadai_aktif', 'ditebus', 'dilelang'));
ALTER TABLE [dbo].[TransaksiGadai] ADD CONSTRAINT [CK_TransaksiGadai_metode_tebus] CHECK ([metode_tebus] IN ('tunai', 'transfer'));
ALTER TABLE [dbo].[TransaksiGadai] ADD CONSTRAINT [CK_TransaksiGadai_sumber_data] CHECK ([sumber_data] IN ('asli', 'sintetis'));
ALTER TABLE [dbo].[PembayaranBunga] ADD CONSTRAINT [CK_PembayaranBunga_metode] CHECK ([metode] IN ('tunai', 'transfer'));
ALTER TABLE [dbo].[PembayaranBunga] ADD CONSTRAINT [CK_PembayaranBunga_status] CHECK ([status] IN ('valid', 'batal'));
ALTER TABLE [dbo].[BuktiPembayaran] ADD CONSTRAINT [CK_BuktiPembayaran_jenis] CHECK ([jenis] IN ('bunga', 'tebus'));
ALTER TABLE [dbo].[BuktiPembayaran] ADD CONSTRAINT [CK_BuktiPembayaran_status] CHECK ([status] IN ('menunggu', 'diterima', 'ditolak'));
ALTER TABLE [dbo].[RekeningKoperasi] ADD CONSTRAINT [CK_RekeningKoperasi_nomor_rekening] CHECK ([nomor_rekening] NOT LIKE '%[^0-9]%' AND LEN([nomor_rekening]) BETWEEN 5 AND 20);
ALTER TABLE [dbo].[PrediksiTunggakan] ADD CONSTRAINT [CK_PrediksiTunggakan_probabilitas_menunggak] CHECK ([probabilitas_menunggak] >= 0 AND [probabilitas_menunggak] <= 1);
ALTER TABLE [dbo].[PrediksiTunggakan] ADD CONSTRAINT [CK_PrediksiTunggakan_label_risiko] CHECK ([label_risiko] IN ('tinggi', 'sedang', 'rendah'));
ALTER TABLE [dbo].[PercakapanAsisten] ADD CONSTRAINT [CK_PercakapanAsisten_intent] CHECK ([intent] IN ('ketentuan_gadai', 'jenis_barang', 'cara_tebus', 'status_transaksi', 'keluhan', 'di_luar_konteks'));
ALTER TABLE [dbo].[PercakapanAsisten] ADD CONSTRAINT [CK_PercakapanAsisten_status] CHECK ([status] IN ('ok', 'fallback', 'galat'));
ALTER TABLE [dbo].[PercakapanAsisten] ADD CONSTRAINT [CK_PercakapanAsisten_sentimen] CHECK ([sentimen] IN ('positif', 'negatif'));
ALTER TABLE [dbo].[Eskalasi] ADD CONSTRAINT [CK_Eskalasi_status] CHECK ([status] IN ('baru', 'ditindaklanjuti'));

-- 2. Filtered unique index: UNIQUE yang boleh NULL (nama indeks sama dengan bawaan Prisma)
ALTER TABLE [dbo].[Anggota] DROP CONSTRAINT [Anggota_pengguna_id_key];
CREATE UNIQUE NONCLUSTERED INDEX [Anggota_pengguna_id_key] ON [dbo].[Anggota]([pengguna_id]) WHERE [pengguna_id] IS NOT NULL;
ALTER TABLE [dbo].[Anggota] DROP CONSTRAINT [Anggota_kode_anggota_key];
CREATE UNIQUE NONCLUSTERED INDEX [Anggota_kode_anggota_key] ON [dbo].[Anggota]([kode_anggota]) WHERE [kode_anggota] IS NOT NULL;
ALTER TABLE [dbo].[Anggota] DROP CONSTRAINT [Anggota_kode_pendaftaran_key];
CREATE UNIQUE NONCLUSTERED INDEX [Anggota_kode_pendaftaran_key] ON [dbo].[Anggota]([kode_pendaftaran]) WHERE [kode_pendaftaran] IS NOT NULL;
ALTER TABLE [dbo].[Anggota] DROP CONSTRAINT [Anggota_nik_hmac_key];
CREATE UNIQUE NONCLUSTERED INDEX [Anggota_nik_hmac_key] ON [dbo].[Anggota]([nik_hmac]) WHERE [nik_hmac] IS NOT NULL;
ALTER TABLE [dbo].[PembayaranBunga] DROP CONSTRAINT [PembayaranBunga_bukti_id_key];
CREATE UNIQUE NONCLUSTERED INDEX [PembayaranBunga_bukti_id_key] ON [dbo].[PembayaranBunga]([bukti_id]) WHERE [bukti_id] IS NOT NULL;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
