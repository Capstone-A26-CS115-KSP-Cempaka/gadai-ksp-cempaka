import { env } from '../../config/env.js';
import { callAiService } from '../../lib/aiClient.js';
import { prisma } from '../../lib/prisma.js';
import { tambahBulan } from '../../utils/hitung.js';

/**
 * Prediksi risiko tunggakan (FR-19). Modul: prediksi · Penanggung jawab: Patrich (model di ai-service/).
 *
 * Alur: backend mengirim data mentah satu anggota ke ai-service (POST /api/v1/prediction/next-action),
 * lalu menyimpan hasilnya ke PrediksiTunggakan, satu baris per gadai per periode (upsert).
 * - Dipicu setiap gadai aktif, bunga dibayar/dibatalkan, atau transaksi dikoreksi (perbaruiPrediksi),
 *   tanpa ditunggu: aksi pengurus tidak pernah gagal atau lambat karena model.
 * - Jadwal harian (prediksi.jadwal.js): isi hasil_aktual, lalu prediksi ulang semua gadai aktif
 *   (membuat periode baru dan mengulang yang kemarin gagal).
 * Front-end tidak pernah memanggil ai-service langsung (NFR-14); data pribadi tidak dikirim, hanya
 * kode anggota, tanggal daftar, dan kecamatan.
 */

export const LABEL_RISIKO = ['tinggi', 'sedang', 'rendah'];
const JAM = 3_600_000;
const HARI = 24 * JAM;
const PERIKSA_HASIL_HARI = 90; // hasil_aktual yang masih kosong setelah ini tidak dinilai (gadai selesai)
const TANGGAL = /^\d{4}-\d{2}-\d{2}$/;

/** Tanggal WIB dari sebuah waktu, sebagai Date UTC tengah malam (sama dengan kolom @db.Date). */
export const hariWib = (waktu) => {
  const wib = new Date(new Date(waktu).getTime() + 7 * JAM);
  return new Date(Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate()));
};
const keTanggal = (teks) => new Date(`${teks}T00:00:00Z`);
const iso = (d) => (d ? new Date(d).toISOString() : null);

/** Kecamatan dari alamat, pola sama dengan data latih (ai-service data.rapikan_anggota). */
export function kecamatanDari(alamat) {
  const m = /Kec\. ([^,]+), Kab\. /.exec(alamat ?? '');
  return m ? m[1].trim() : null;
}

/** Data mentah satu anggota sesuai kontrak ai-service; `target` = gadai berstatus Gadai Aktif. */
export async function dataAnggota(anggotaId, sekarang = new Date()) {
  const a = await prisma.anggota.findUnique({
    where: { id: anggotaId },
    select: {
      id: true,
      kode_anggota: true,
      alamat: true,
      dibuat_pada: true,
      transaksi: {
        select: {
          id: true,
          kode: true,
          status: true,
          tanggal_gadai: true,
          tanggal_tebus: true,
          tanggal_lelang: true,
          pinjaman_diminta: true,
          pinjaman_disetujui: true,
          pinjaman_maks_acuan: true,
          jenis_barang: { select: { nama: true } },
          pembayaran_bunga: {
            where: { status: 'valid' }, // yang dibatalkan tidak memperpanjang jatuh tempo
            select: { tanggal_bayar: true, bulan_sampai: true },
          },
        },
      },
    },
  });
  if (!a) return null;
  const aktif = a.transaksi.filter((t) => t.status === 'gadai_aktif');
  return {
    idPerKode: new Map(aktif.map((t) => [t.kode, t.id])),
    permintaan: {
      waktu_prediksi: sekarang.toISOString(),
      anggota: {
        kode: a.kode_anggota ?? `ID-${a.id}`,
        tanggal_daftar: iso(a.dibuat_pada),
        kecamatan: kecamatanDari(a.alamat),
      },
      gadai: a.transaksi.map((t) => ({
        kode: t.kode,
        tanggal_gadai: iso(t.tanggal_gadai),
        tanggal_tebus: iso(t.tanggal_tebus),
        tanggal_lelang: iso(t.tanggal_lelang),
        jenis_barang: t.jenis_barang.nama,
        pinjaman_diminta: Number(t.pinjaman_diminta),
        pinjaman_disetujui: Number(t.pinjaman_disetujui),
        pinjaman_maks_acuan: Number(t.pinjaman_maks_acuan),
      })),
      pembayaran: a.transaksi.flatMap((t) =>
        t.pembayaran_bunga.map((p) => ({
          kode_gadai: t.kode,
          tanggal_bayar: iso(p.tanggal_bayar),
          bulan_sampai: p.bulan_sampai,
        })),
      ),
      target: aktif.map((t) => t.kode),
    },
  };
}

/** Satu hasil dari ai-service layak disimpan? (jawaban rusak tidak boleh masuk basis data) */
export function hasilSah(h) {
  return (
    h &&
    typeof h.kode === 'string' &&
    TANGGAL.test(h.periode ?? '') &&
    TANGGAL.test(h.jatuh_tempo_target ?? '') &&
    Number.isFinite(h.probabilitas_menunggak) &&
    h.probabilitas_menunggak >= 0 &&
    h.probabilitas_menunggak <= 1 &&
    LABEL_RISIKO.includes(h.label_risiko) &&
    typeof h.alasan === 'string' &&
    h.alasan.length > 0 &&
    h.alasan.length <= 200
  );
}

/**
 * Prediksi semua gadai aktif milik satu anggota lalu simpan (upsert per transaksi + periode).
 * @returns {Promise<number|null>} jumlah baris tersimpan; null bila ai-service gagal / mati
 */
export async function prediksiAnggota(anggotaId, sekarang = new Date()) {
  const d = await dataAnggota(anggotaId, sekarang);
  if (!d || d.idPerKode.size === 0) return 0;
  const ai = await callAiService('/api/v1/prediction/next-action', d.permintaan);
  if (!Array.isArray(ai?.prediksi) || typeof ai.versi_model !== 'string') return null;

  const simpan = ai.prediksi
    .filter((h) => hasilSah(h) && d.idPerKode.has(h.kode))
    .map((h) => {
      const isi = {
        jatuh_tempo_target: keTanggal(h.jatuh_tempo_target),
        probabilitas_menunggak: h.probabilitas_menunggak,
        label_risiko: h.label_risiko,
        alasan: h.alasan,
        versi_model: ai.versi_model.slice(0, 20),
      };
      const kunci = { transaksi_id: d.idPerKode.get(h.kode), periode: keTanggal(h.periode) };
      return prisma.prediksiTunggakan.upsert({
        where: { transaksi_id_periode: kunci },
        create: { ...kunci, ...isi, dibuat_pada: sekarang },
        update: { ...isi, dibuat_pada: sekarang }, // dibuat_pada = saat prediksi terakhir dibuat
      });
    });
  if (simpan.length < ai.prediksi.length) {
    console.error(
      `Prediksi anggota ${anggotaId}: ${ai.prediksi.length - simpan.length} hasil diabaikan.`,
    );
  }
  if (simpan.length) await prisma.$transaction(simpan);
  return simpan.length;
}

/**
 * Pemicu setelah kejadian tersimpan (gadai aktif, bunga dibayar/dibatalkan, koreksi). Dipanggil
 * TANPA await: tidak pernah melempar galat dan tidak menunda balasan ke pengurus. Seluruh gadai aktif
 * anggota itu ikut diperbarui, karena riwayat bayarnya dipakai bersama.
 * Tanpa AI_SERVICE_URL (mis. saat tes) tidak melakukan apa pun.
 * @param {number} transaksiId
 * @param {{ hapusBelumDinilai?: boolean }} opsi true setelah koreksi tanggal gadai/pinjaman:
 *   prediksi yang belum dinilai dihapus dulu karena periodenya bisa bergeser.
 */
export async function perbaruiPrediksi(transaksiId, { hapusBelumDinilai = false } = {}) {
  if (!env.aiService.url) return null;
  try {
    const t = await prisma.transaksiGadai.findUnique({
      where: { id: transaksiId },
      select: { anggota_id: true },
    });
    if (!t) return null;
    if (hapusBelumDinilai) {
      await prisma.prediksiTunggakan.deleteMany({
        where: { transaksi_id: transaksiId, hasil_aktual: null },
      });
    }
    const n = await prediksiAnggota(t.anggota_id);
    if (n === null)
      console.error(`Prediksi transaksi ${transaksiId} gagal; diulang jadwal harian.`);
    return n;
  } catch (err) {
    console.error(`Prediksi transaksi ${transaksiId} gagal:`, err.message);
    return null;
  }
}

/**
 * Hasil nyata satu prediksi, aturan sama dengan label latih (ai-service/app/ds_prediksi_tunggakan/label.py):
 * true = bunga bulan ke-n belum lunas sampai akhir hari jatuh tempo (23.59 WIB), tanpa toleransi hari;
 * false = sudah lunas, atau ditebus pada hari jatuh tempo (biaya tebus melunasi bunga);
 * null = tidak dinilai (gadai selesai sebelum jatuh tempo, atau tanggal gadai sudah dikoreksi).
 * @param {{ tanggal_gadai: Date, tanggal_tebus: Date|null, tanggal_lelang: Date|null,
 *   pembayaran: { tanggal_bayar: Date, bulan_sampai: number }[] }} t pembayaran valid saja
 * @param {Date} jatuhTempo kolom jatuh_tempo_target (Date UTC tengah malam)
 */
export function nilaiHasilAktual(t, jatuhTempo) {
  const gadai = hariWib(t.tanggal_gadai);
  const jt = new Date(jatuhTempo);
  const n =
    (jt.getUTCFullYear() - gadai.getUTCFullYear()) * 12 + jt.getUTCMonth() - gadai.getUTCMonth();
  if (n < 1 || tambahBulan(gadai, n).getTime() !== jt.getTime()) return null;

  const selesai = t.tanggal_tebus ?? t.tanggal_lelang;
  if (selesai && hariWib(selesai) < jt) return null;
  if (t.tanggal_tebus && hariWib(t.tanggal_tebus).getTime() === jt.getTime()) return false;

  const batas = jt.getTime() + HARI - 7 * JAM; // 00.00 WIB hari berikutnya
  const terbayar = Math.max(
    0,
    ...t.pembayaran
      .filter((p) => new Date(p.tanggal_bayar).getTime() < batas)
      .map((p) => p.bulan_sampai),
  );
  return terbayar < n;
}

/**
 * Isi hasil_aktual untuk prediksi yang jatuh tempo targetnya sudah lewat (FR-19, pemantauan model).
 * @returns {Promise<{ menunggak: number, lancar: number }>}
 */
export async function isiHasilAktual(sekarang = new Date()) {
  const hari = hariWib(sekarang);
  const baris = await prisma.prediksiTunggakan.findMany({
    where: {
      hasil_aktual: null,
      jatuh_tempo_target: { lt: hari, gte: new Date(hari.getTime() - PERIKSA_HASIL_HARI * HARI) },
    },
    select: {
      id: true,
      jatuh_tempo_target: true,
      transaksi: {
        select: {
          tanggal_gadai: true,
          tanggal_tebus: true,
          tanggal_lelang: true,
          pembayaran_bunga: {
            where: { status: 'valid' },
            select: { tanggal_bayar: true, bulan_sampai: true },
          },
        },
      },
    },
  });
  const kelompok = { true: [], false: [] };
  for (const b of baris) {
    const { pembayaran_bunga: pembayaran, ...t } = b.transaksi;
    const hasil = nilaiHasilAktual({ ...t, pembayaran }, b.jatuh_tempo_target);
    if (hasil !== null) kelompok[hasil].push(b.id);
  }
  for (const [nilai, id] of Object.entries(kelompok)) {
    if (id.length) {
      await prisma.prediksiTunggakan.updateMany({
        where: { id: { in: id }, hasil_aktual: null },
        data: { hasil_aktual: nilai === 'true' },
      });
    }
  }
  return { menunggak: kelompok.true.length, lancar: kelompok.false.length };
}

/**
 * Pekerjaan harian: isi hasil_aktual, lalu prediksi ulang semua anggota yang punya gadai aktif.
 * Anggota diproses satu per satu; satu yang gagal tidak menghentikan yang lain.
 */
export async function prediksiHarian(sekarang = new Date()) {
  const hasil_aktual = await isiHasilAktual(sekarang);
  const ringkas = { hasil_aktual, anggota: 0, tersimpan: 0, gagal: 0 };
  if (!env.aiService.url) return ringkas;
  const daftar = await prisma.transaksiGadai.findMany({
    where: { status: 'gadai_aktif' },
    distinct: ['anggota_id'],
    select: { anggota_id: true },
  });
  for (const { anggota_id: id } of daftar) {
    ringkas.anggota += 1;
    try {
      const n = await prediksiAnggota(id, sekarang);
      if (n === null) ringkas.gagal += 1;
      else ringkas.tersimpan += n;
    } catch (err) {
      ringkas.gagal += 1;
      console.error(`Prediksi harian anggota ${id} gagal:`, err.message);
    }
  }
  return ringkas;
}
