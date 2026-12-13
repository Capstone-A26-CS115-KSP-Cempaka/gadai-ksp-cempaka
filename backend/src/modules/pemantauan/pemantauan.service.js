import Joi from 'joi';
import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { bulanTertunggak } from '../../utils/hitung.js';
import { bacaParameter } from '../katalog/katalog.service.js';
import { tanggalWib } from '../pengajuan/pengajuan.peninjauan.js';
import { LABEL_RISIKO } from '../prediksi/prediksi.service.js';

/**
 * Pemantauan gadai aktif: penanda jatuh tempo, tunggakan, dan lelang (FR-18, BR-04).
 * Penanggung jawab: Daniel.
 *
 * Prediksi risiko tunggakan (FR-19, modul prediksi/): prediksi terbaru yang jatuh tempo targetnya
 * belum lewat; null bila belum ada (mis. ai-service mati) sampai jadwal harian memperbaruinya.
 */

// Urutan = tingkat keparahan (paling parah dulu di daftar).
export const PENANDA = ['siap_lelang', 'mendekati_lelang', 'menunggak', 'mendekati_jatuh_tempo'];
export const RISIKO = [...LABEL_RISIKO, 'belum_ada'];
const HARI = 86_400_000;

const tanggal = Joi.string()
  .pattern(/^\d{4}-\d{2}-\d{2}$/)
  .messages({ '*': 'Tanggal jatuh tempo harus berformat YYYY-MM-DD.' });

export const daftarQuery = Joi.object({
  penanda: Joi.string().valid(...PENANDA),
  risiko: Joi.string().valid(...RISIKO),
  cari: Joi.string().trim().max(100).allow(''),
  // FR-11: saring jenis barang & rentang jatuh tempo (YYYY-MM-DD, inklusif).
  jenis_barang_id: Joi.number().integer().positive(),
  jatuh_tempo_dari: tanggal,
  jatuh_tempo_sampai: tanggal,
});

/**
 * Penanda satu gadai aktif. ≥ batas lelang → Siap lelang, satu bulan sebelumnya → Mendekati
 * lelang, tertunggak lainnya → Menunggak, jatuh tempo ≤ ambang hari → Mendekati jatuh tempo.
 * BR-25: selama ada bukti transfer Menunggu, paling tinggi Mendekati lelang.
 * @returns {string|null} null = lancar
 */
export function penanda(tertunggak, sisaHari, { ambang, batasLelang }, adaBukti = false) {
  if (tertunggak >= batasLelang) return adaBukti ? 'mendekati_lelang' : 'siap_lelang';
  if (tertunggak === batasLelang - 1) return 'mendekati_lelang';
  if (tertunggak > 0) return 'menunggak';
  if (sisaHari <= ambang) return 'mendekati_jatuh_tempo';
  return null;
}

/**
 * Daftar gadai aktif + penanda + prediksi; `ringkasan` dihitung sebelum saringan penanda/risiko
 * (untuk chip filter). `ringkasan.risiko` = jumlah per label prediksi (belum_ada = tanpa prediksi).
 * @param {{ penanda?: string, risiko?: string, cari?: string }} q
 */
export async function daftarPemantauan(
  { penanda: saring, risiko, cari, jenis_barang_id, jatuh_tempo_dari, jatuh_tempo_sampai },
  sekarang = new Date(),
) {
  const { ambang_jatuh_tempo_hari: ambang, batas_lelang_bulan: batasLelang } = await bacaParameter([
    'ambang_jatuh_tempo_hari',
    'batas_lelang_bulan',
  ]);
  // SQL Server LIKE: % _ [ ditulis dalam [ ] supaya dicari apa adanya, bukan jadi wildcard.
  const kata = cari?.trim().replace(/[%_[]/g, '[$&]');
  const hari = tanggalWib(sekarang);
  const baris = await prisma.transaksiGadai.findMany({
    where: {
      status: 'gadai_aktif',
      ...(kata && {
        OR: [
          { kode: { contains: kata } },
          { nama_barang_snap: { contains: kata } },
          { anggota: { nama_sesuai_ktp: { contains: kata } } },
          { anggota: { kode_anggota: { contains: kata } } },
          { anggota: { nomor_telepon: { contains: kata } } },
        ],
      }),
    },
    select: {
      kode: true,
      jenis_barang_id: true,
      nama_barang_snap: true,
      tanggal_gadai: true,
      jatuh_tempo: true,
      pinjaman_disetujui: true,
      bunga_per_bulan: true,
      bunga_persen: true,
      anggota: { select: { kode_anggota: true, nama_sesuai_ktp: true } },
      pembayaran_bunga: {
        where: { status: 'valid' },
        orderBy: { bulan_sampai: 'desc' },
        take: 1,
        select: { bulan_sampai: true },
      },
      _count: { select: { bukti_pembayaran: { where: { status: 'menunggu' } } } },
      // Prediksi terbaru yang jatuh temponya belum lewat (bunga dibayar di muka → periode depan).
      prediksi_tunggakan: {
        where: { jatuh_tempo_target: { gte: hari } },
        orderBy: { periode: 'desc' },
        take: 1,
        select: {
          label_risiko: true,
          probabilitas_menunggak: true,
          alasan: true,
          jatuh_tempo_target: true,
          dibuat_pada: true,
        },
      },
    },
  });

  const semua = baris.map((t) => {
    const tertunggak = bulanTertunggak(
      tanggalWib(t.tanggal_gadai),
      t.pembayaran_bunga[0]?.bulan_sampai ?? 0,
      hari,
    );
    const sisaHari = Math.round((t.jatuh_tempo - hari) / HARI);
    const adaBukti = t._count.bukti_pembayaran > 0;
    return {
      kode: t.kode,
      jenis_barang_id: t.jenis_barang_id,
      nama_barang: t.nama_barang_snap,
      anggota: { kode_anggota: t.anggota.kode_anggota, nama: t.anggota.nama_sesuai_ktp },
      pinjaman: Number(t.pinjaman_disetujui),
      bunga_per_bulan: Number(t.bunga_per_bulan),
      bunga_persen: Number(t.bunga_persen),
      tanggal_gadai: tanggalWib(t.tanggal_gadai).toISOString().slice(0, 10),
      jatuh_tempo: t.jatuh_tempo.toISOString().slice(0, 10),
      sisa_hari: sisaHari,
      bulan_terbayar: t.pembayaran_bunga[0]?.bulan_sampai ?? 0,
      bulan_tertunggak: tertunggak,
      penanda: penanda(tertunggak, sisaHari, { ambang, batasLelang }, adaBukti),
      ada_bukti_menunggu: adaBukti,
      prediksi: keJsonPrediksi(t.prediksi_tunggakan?.[0]),
    };
  });

  const ringkasan = Object.fromEntries(
    PENANDA.map((p) => [p, semua.filter((t) => t.penanda === p).length]),
  );
  const labelRisiko = (t) => t.prediksi?.label_risiko ?? 'belum_ada';
  ringkasan.risiko = Object.fromEntries(
    RISIKO.map((r) => [r, semua.filter((t) => labelRisiko(t) === r).length]),
  );
  const tingkat = (t) => (t.penanda ? PENANDA.indexOf(t.penanda) : PENANDA.length);
  // Kartu ringkasan tetap menghitung semua gadai aktif; saringan hanya untuk daftar.
  const data = semua
    .filter(
      (t) =>
        (!saring || t.penanda === saring) &&
        (!risiko || labelRisiko(t) === risiko) &&
        (!jenis_barang_id || t.jenis_barang_id === jenis_barang_id) &&
        (!jatuh_tempo_dari || t.jatuh_tempo >= jatuh_tempo_dari) &&
        (!jatuh_tempo_sampai || t.jatuh_tempo <= jatuh_tempo_sampai),
    )
    .sort((a, b) => tingkat(a) - tingkat(b) || a.sisa_hari - b.sisa_hari);
  return { ringkasan: { ...ringkasan, total_aktif: semua.length }, data };
}

/** Baris PrediksiTunggakan → JSON halaman (Decimal → angka, tanggal → YYYY-MM-DD). */
function keJsonPrediksi(p) {
  if (!p) return null;
  return {
    label_risiko: p.label_risiko,
    probabilitas_menunggak: Number(p.probabilitas_menunggak),
    alasan: p.alasan,
    jatuh_tempo_target: p.jatuh_tempo_target.toISOString().slice(0, 10),
    diperbarui_pada: p.dibuat_pada.toISOString(),
  };
}

/**
 * Kontak anggota pemilik gadai untuk tombol "Hubungi" di Pemantauan (FR-18). Hanya pengurus:
 * pemilik tidak boleh melihat alamat & nomor HP (PRD 2.1). Diambil saat pop up dibuka supaya
 * nomor HP tidak ikut terkirim di daftar semua gadai aktif.
 * @param {string} kode kode transaksi, mis. GD-2606-0041
 * @throws {AppError} 404 bila gadai tidak ada
 */
export async function kontakGadai(kode) {
  const t = await prisma.transaksiGadai.findUnique({
    where: { kode },
    select: {
      kode: true,
      anggota: {
        select: {
          id: true,
          kode_anggota: true,
          nama_sesuai_ktp: true,
          nomor_telepon: true,
          alamat: true,
        },
      },
    },
  });
  if (!t) throw AppError.notFound('Gadai tidak ditemukan.');
  const a = t.anggota;
  return {
    kode: t.kode,
    anggota: {
      id: a.id,
      kode_anggota: a.kode_anggota,
      nama: a.nama_sesuai_ktp,
      nomor_telepon: a.nomor_telepon,
      alamat: a.alamat,
    },
  };
}
