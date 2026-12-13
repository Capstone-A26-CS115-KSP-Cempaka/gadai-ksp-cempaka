import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { biayaTebus, jatuhTempo } from '../../utils/hitung.js';
import { bacaParameter } from '../katalog/katalog.service.js';
import { tanggalWib } from '../pengajuan/pengajuan.peninjauan.js';

/**
 * Gadai Saya: daftar & detail transaksi milik anggota yang masuk (FR-39, BR-02, BR-03, BR-05).
 * Modul: transaksi (sisi anggota, hanya membaca) · Penanggung jawab: Hafizh
 * Rumus memakai utils/hitung.js yang sama dengan sisi pengurus, jadi angkanya tidak bisa beda.
 * Penanda menunggak/siap lelang (FR-18) milik Daniel; di sini hanya jumlah jatuh tempo yang lewat.
 */

const HARI = 86_400_000;
const iso = (d) => d?.toISOString().slice(0, 10) ?? null;

const PILIH = {
  kode: true,
  nama_barang_snap: true,
  jumlah: true,
  status: true,
  pinjaman_disetujui: true,
  bunga_persen: true,
  bunga_per_bulan: true,
  tanggal_gadai: true,
  jatuh_tempo: true,
  tanggal_tebus: true,
  pokok_tebus: true,
  bunga_tebus: true,
  tanggal_masuk_lelang: true,
  tanggal_lelang: true,
  jenis_barang: { select: { nama: true, satuan: true } },
  _count: { select: { bukti_pembayaran: { where: { status: 'menunggu' } } } },
  pembayaran_bunga: {
    where: { status: 'valid' }, // pembayaran batal tidak dihitung (BR-09)
    orderBy: { bulan_dari: 'asc' },
    select: {
      kode_kuitansi: true,
      tanggal_bayar: true,
      bulan_dari: true,
      bulan_sampai: true,
      nominal: true,
      metode: true,
    },
  },
};

/**
 * Baris DB → JSON untuk anggota, termasuk tagihan per hari ini (BR-05).
 * @param {object} t transaksi dengan bentuk PILIH
 * @param {Date} hari tanggal WIB hari ini (tengah malam UTC)
 */
export function ringkasGadai(t, hari) {
  const aktif = t.status === 'gadai_aktif';
  const pinjaman = Number(t.pinjaman_disetujui);
  const tanggalGadai = tanggalWib(t.tanggal_gadai);
  const terbayar = Math.max(0, ...t.pembayaran_bunga.map((b) => b.bulan_sampai));
  const tagihan = aktif
    ? biayaTebus({
        pinjaman,
        bungaPersen: Number(t.bunga_persen),
        tanggalGadai,
        hari,
        bulanTerbayar: terbayar,
      })
    : null;
  let terlewat = 0;
  while (aktif && jatuhTempo(tanggalGadai, terbayar + terlewat) < hari) terlewat++;

  return {
    kode: t.kode,
    nama_barang: t.nama_barang_snap,
    jenis: t.jenis_barang.nama,
    satuan: t.jenis_barang.satuan,
    jumlah: Number(t.jumlah),
    status: t.status,
    pinjaman,
    bunga_persen: Number(t.bunga_persen),
    bunga_per_bulan: Number(t.bunga_per_bulan),
    tanggal_gadai: iso(tanggalGadai),
    jatuh_tempo: iso(t.jatuh_tempo),
    bulan_terbayar: terbayar,
    hari_ke_jatuh_tempo: aktif ? Math.round((t.jatuh_tempo - hari) / HARI) : null,
    jatuh_tempo_terlewat: terlewat,
    bulan_belum_dibayar: tagihan?.bulan_tertunggak ?? null, // termasuk bulan berjalan
    tagihan_bunga: tagihan ? tagihan.biaya - pinjaman : null,
    biaya_tebus: tagihan?.biaya ?? null,
    tanggal_tebus: t.tanggal_tebus,
    total_tebus: t.tanggal_tebus ? Number(t.pokok_tebus) + Number(t.bunga_tebus) : null,
    tanggal_masuk_lelang: t.tanggal_masuk_lelang,
    tanggal_lelang: t.tanggal_lelang,
    bukti_menunggu: t._count.bukti_pembayaran > 0, // satu bukti menunggu per gadai (BR-24)
  };
}

/**
 * Jadwal bunga per bulan: yang sudah dibayar, lalu yang belum (minimal sampai masa gadai).
 * @returns {Array<{ bulan: number, jatuh_tempo: string, status: 'dibayar'|'terlewat'|'berikutnya'|'akan_datang',
 *   kode_kuitansi: string|null, tanggal_bayar: Date|null }>}
 */
export function jadwalBunga(t, ringkas, masaBulan) {
  const tanggalGadai = tanggalWib(t.tanggal_gadai);
  const { bulan_terbayar: terbayar, jatuh_tempo_terlewat: terlewat } = ringkas;
  const akhir =
    ringkas.status === 'gadai_aktif' ? Math.max(masaBulan, terbayar + terlewat + 1) : terbayar;
  return Array.from({ length: akhir }, (_, i) => {
    const bulan = i + 1;
    const bayar = t.pembayaran_bunga.find((b) => b.bulan_dari <= bulan && bulan <= b.bulan_sampai);
    const status = bayar
      ? 'dibayar'
      : bulan <= terbayar + terlewat
        ? 'terlewat'
        : bulan === terbayar + terlewat + 1
          ? 'berikutnya'
          : 'akan_datang';
    return {
      bulan,
      jatuh_tempo: iso(jatuhTempo(tanggalGadai, i)),
      status,
      kode_kuitansi: bayar?.kode_kuitansi ?? null,
      tanggal_bayar: bayar?.tanggal_bayar ?? null,
    };
  });
}

/** Id anggota dari token, bukan dari URL, supaya gadai orang lain tidak bisa diminta. */
async function anggotaDari(penggunaId) {
  const anggota = await prisma.anggota.findUnique({
    where: { pengguna_id: penggunaId },
    select: { id: true },
  });
  if (!anggota) throw AppError.forbidden();
  return anggota;
}

/**
 * Semua gadai milik anggota, terbaru dulu (A10).
 * @param {number} penggunaId
 * @returns {Promise<{ transaksi: object[], ambang_hari: number }>}
 */
export async function daftarGadaiSaya(penggunaId) {
  const anggota = await anggotaDari(penggunaId);
  const baris = await prisma.transaksiGadai.findMany({
    where: { anggota_id: anggota.id },
    orderBy: { tanggal_gadai: 'desc' },
    select: PILIH,
  });
  const { ambang_jatuh_tempo_hari } = await bacaParameter(['ambang_jatuh_tempo_hari']);
  const hari = tanggalWib(new Date());
  return {
    transaksi: baris.map((t) => ringkasGadai(t, hari)),
    ambang_hari: ambang_jatuh_tempo_hari,
  };
}

/**
 * Detail satu gadai: ringkasan, jadwal bunga, riwayat pembayaran termasuk yang dibatalkan (A11).
 * Gadai milik orang lain dibalas 404 supaya kodenya tidak bisa ditebak.
 * @param {number} penggunaId
 * @param {string} kode GD-YYMM-NNNN
 * @throws {AppError} 404 bila tidak ada / bukan miliknya
 */
export async function detailGadaiSaya(penggunaId, kode) {
  const anggota = await anggotaDari(penggunaId);
  const t = await prisma.transaksiGadai.findFirst({
    where: { kode, anggota_id: anggota.id },
    select: PILIH,
  });
  if (!t) throw AppError.notFound('Gadai tidak ditemukan.');
  const { ambang_jatuh_tempo_hari, masa_gadai_bulan } = await bacaParameter([
    'ambang_jatuh_tempo_hari',
    'masa_gadai_bulan',
  ]);
  // Riwayat juga memuat pembayaran yang dibatalkan pengurus (FR-16) beserta alasannya, supaya
  // anggota tahu kenapa bulan itu kembali belum dibayar; hitungan tetap hanya memakai yang valid.
  const riwayat = await prisma.pembayaranBunga.findMany({
    where: { transaksi: { kode, anggota_id: anggota.id } },
    orderBy: { tanggal_bayar: 'desc' },
    select: { ...PILIH.pembayaran_bunga.select, status: true, alasan_batal: true },
  });
  const ringkas = ringkasGadai(t, tanggalWib(new Date()));
  return {
    ...ringkas,
    ambang_hari: ambang_jatuh_tempo_hari,
    jadwal: jadwalBunga(t, ringkas, masa_gadai_bulan),
    riwayat: riwayat.map((b) => ({ ...b, nominal: Number(b.nominal) })),
  };
}

/** GET /api/v1/transaksi (anggota) */
export async function getDaftarSaya(req, res, next) {
  try {
    res.json(await daftarGadaiSaya(req.user.id));
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/transaksi/:kode (anggota pemilik) */
export async function getDetailSaya(req, res, next) {
  try {
    res.json(await detailGadaiSaya(req.user.id, req.validated.params.kode));
  } catch (err) {
    next(err);
  }
}
