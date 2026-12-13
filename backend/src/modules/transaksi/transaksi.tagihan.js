import Joi from 'joi';
import { biayaTebus, bungaBulanan, tambahBulan } from '../../utils/hitung.js';
import { bacaParameter } from '../katalog/katalog.service.js';
import { tanggalWib } from '../pengajuan/pengajuan.peninjauan.js';
import { daftarPemantauan } from '../pemantauan/pemantauan.service.js';

/**
 * Daftar Tagihan untuk tab Tagihan di Pembayaran & Tebus (Pengurus). Penanggung jawab: Daniel.
 * Hanya gadai yang perlu ditagih: "Perlu segera" (menunggak / mendekati / siap lelang) dan
 * "Jatuh tempo ≤ ambang hari" (bawaan 7). Penanda & urutan dipakai ulang dari Pemantauan (FR-18).
 */

export const FILTER = ['semua', 'menunggak', 'tujuh_hari'];
const HARI = 86_400_000;
const PERLU_SEGERA = ['siap_lelang', 'mendekati_lelang', 'menunggak'];

export const tagihanDaftarQuery = Joi.object({
  filter: Joi.string()
    .valid(...FILTER)
    .default('semua'),
  cari: Joi.string().trim().max(100).allow(''),
  // Per halaman seperti Pemantauan; tanpa page = semua (pemakai lama).
  page: Joi.number().integer().min(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
});

/**
 * Satu baris tagihan. Mendekati/siap lelang → tagihan = total tebus + sisa hari sebelum siap
 * lelang; lainnya → bunga bulan tertua yang belum dibayar sampai bulan tertunggak terakhir.
 */
export function barisTagihan(t, hari, batasLelang) {
  const tanggalGadai = new Date(`${t.tanggal_gadai}T00:00:00Z`);
  const grup = PERLU_SEGERA.includes(t.penanda) ? 'perlu_segera' : 'tujuh_hari';
  const lelang = t.penanda === 'siap_lelang' || t.penanda === 'mendekati_lelang';
  const dari = t.bulan_terbayar + 1;
  const bulan = Math.max(1, t.bulan_tertunggak);
  // Rumus yang sama dengan simpan bayar (bungaBulanan) dan simpan tebus (biayaTebus, BR-05).
  const tagihan = lelang
    ? {
        jenis: 'tebus',
        nominal: biayaTebus({
          pinjaman: t.pinjaman,
          bungaPersen: t.bunga_persen,
          tanggalGadai,
          hari,
          bulanTerbayar: t.bulan_terbayar,
        }).biaya,
      }
    : {
        jenis: 'bunga',
        nominal: bungaBulanan(t.pinjaman, t.bunga_persen) * bulan,
        bulan_dari: dari,
        bulan_sampai: dari + bulan - 1,
      };
  // Hari terakhir sebelum tertunggak mencapai batas lelang (tambahBulan, lihat bulanTertunggak).
  const batasTebus = tambahBulan(tanggalGadai, t.bulan_terbayar + batasLelang);
  return {
    kode: t.kode,
    nama_barang: t.nama_barang,
    anggota: t.anggota,
    grup,
    penanda: t.penanda,
    jatuh_tempo: t.jatuh_tempo,
    sisa_hari: t.sisa_hari,
    bulan_tertunggak: t.bulan_tertunggak,
    sisa_hari_lelang: lelang ? Math.round((batasTebus - hari) / HARI) : null,
    ada_bukti_menunggu: t.ada_bukti_menunggu,
    tagihan,
  };
}

/**
 * Grup Perlu segera selalu di atas grup ≤ ambang hari (urutan Pemantauan di dalam grup tetap),
 * supaya halaman yang dipotong tetap berurutan per grup.
 * @param {{ filter: string, cari?: string, page?: number, limit?: number }} q
 * @returns {Promise<{ jumlah: object, data: object[], meta?: object }>}
 */
export async function daftarTagihan({ filter, cari, page, limit = 20 }, sekarang = new Date()) {
  const { batas_lelang_bulan: batasLelang } = await bacaParameter(['batas_lelang_bulan']);
  const { data } = await daftarPemantauan({ cari }, sekarang);
  const hari = tanggalWib(sekarang);
  const baris = data.filter((t) => t.penanda).map((t) => barisTagihan(t, hari, batasLelang));
  const semua = [
    ...baris.filter((t) => t.grup === 'perlu_segera'),
    ...baris.filter((t) => t.grup === 'tujuh_hari'),
  ];
  const jumlah = {
    semua: semua.length,
    menunggak: semua.filter((t) => t.grup === 'perlu_segera').length,
    tujuh_hari: semua.filter((t) => t.grup === 'tujuh_hari').length,
  };
  const grup = filter === 'menunggak' ? 'perlu_segera' : filter;
  const tersaring = filter === 'semua' ? semua : semua.filter((t) => t.grup === grup);
  if (!page) return { jumlah, data: tersaring };
  const total = tersaring.length;
  return {
    jumlah,
    data: tersaring.slice((page - 1) * limit, page * limit),
    meta: { page, limit, total, total_halaman: Math.max(1, Math.ceil(total / limit)) },
  };
}

export async function getDaftarTagihan(req, res, next) {
  try {
    res.json(await daftarTagihan(req.validated.query));
  } catch (err) {
    next(err);
  }
}
