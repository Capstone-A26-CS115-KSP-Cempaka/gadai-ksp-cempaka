import Joi from 'joi';
import { prisma } from '../../lib/prisma.js';
import { bulanTertunggak } from '../../utils/hitung.js';
import { bacaParameter } from '../katalog/katalog.service.js';
import { tanggalWib } from '../pengajuan/pengajuan.peninjauan.js';

/**
 * Pemantauan gadai aktif: penanda jatuh tempo, tunggakan, dan lelang (FR-18, BR-04).
 * Penanggung jawab: Daniel.
 *
 * BELUM: prediksi risiko tunggakan (FR-19) menunggu layanan AI/DS (ai-service/, Patrich).
 * Sampai itu siap, `prediksi` selalu null dan halaman menampilkan "Prediksi belum tersedia".
 */

// Urutan = tingkat keparahan (paling parah dulu di daftar).
export const PENANDA = ['siap_lelang', 'mendekati_lelang', 'menunggak', 'mendekati_jatuh_tempo'];
const HARI = 86_400_000;

export const daftarQuery = Joi.object({
  penanda: Joi.string().valid(...PENANDA),
  cari: Joi.string().trim().max(100).allow(''),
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
 * Daftar gadai aktif + penanda; `ringkasan` dihitung sebelum saringan penanda (untuk chip filter).
 * @param {{ penanda?: string, cari?: string }} q
 */
export async function daftarPemantauan({ penanda: saring, cari }, sekarang = new Date()) {
  const { ambang_jatuh_tempo_hari: ambang, batas_lelang_bulan: batasLelang } = await bacaParameter([
    'ambang_jatuh_tempo_hari',
    'batas_lelang_bulan',
  ]);
  // SQL Server LIKE: % _ [ ditulis dalam [ ] supaya dicari apa adanya, bukan jadi wildcard.
  const kata = cari?.trim().replace(/[%_[]/g, '[$&]');
  const baris = await prisma.transaksiGadai.findMany({
    where: {
      status: 'gadai_aktif',
      ...(kata && {
        OR: [
          { kode: { contains: kata } },
          { nama_barang_snap: { contains: kata } },
          { anggota: { nama_sesuai_ktp: { contains: kata } } },
          { anggota: { kode_anggota: { contains: kata } } },
        ],
      }),
    },
    select: {
      kode: true,
      nama_barang_snap: true,
      tanggal_gadai: true,
      jatuh_tempo: true,
      pinjaman_disetujui: true,
      bunga_per_bulan: true,
      anggota: { select: { kode_anggota: true, nama_sesuai_ktp: true } },
      pembayaran_bunga: {
        where: { status: 'valid' },
        orderBy: { bulan_sampai: 'desc' },
        take: 1,
        select: { bulan_sampai: true },
      },
      _count: { select: { bukti_pembayaran: { where: { status: 'menunggu' } } } },
    },
  });

  const hari = tanggalWib(sekarang);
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
      nama_barang: t.nama_barang_snap,
      anggota: { kode_anggota: t.anggota.kode_anggota, nama: t.anggota.nama_sesuai_ktp },
      pinjaman: Number(t.pinjaman_disetujui),
      bunga_per_bulan: Number(t.bunga_per_bulan),
      jatuh_tempo: t.jatuh_tempo.toISOString().slice(0, 10),
      sisa_hari: sisaHari,
      bulan_tertunggak: tertunggak,
      penanda: penanda(tertunggak, sisaHari, { ambang, batasLelang }, adaBukti),
      ada_bukti_menunggu: adaBukti,
      prediksi: null, // BELUM: FR-19, lihat catatan di atas.
    };
  });

  const ringkasan = Object.fromEntries(
    PENANDA.map((p) => [p, semua.filter((t) => t.penanda === p).length]),
  );
  const tingkat = (t) => (t.penanda ? PENANDA.indexOf(t.penanda) : PENANDA.length);
  const data = semua
    .filter((t) => !saring || t.penanda === saring)
    .sort((a, b) => tingkat(a) - tingkat(b) || a.sisa_hari - b.sisa_hari);
  return { ringkasan: { ...ringkasan, total_aktif: semua.length }, data };
}
