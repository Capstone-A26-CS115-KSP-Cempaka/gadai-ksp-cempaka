import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { samarkanNomorIdentitas } from '../../utils/samarkan.js';

/**
 * Keluhan anggota dari asisten yang diteruskan ke pengurus (FR-29).
 * Modul: eskalasi · Penanggung jawab: Hafizh (alur keluhan di layanan AI: Danillah)
 *
 * Percakapan menyimpan anggotanya, jadi Eskalasi cukup menunjuk percakapan.
 * NIK/nomor KTP disamarkan saat disimpan dan sekali lagi saat dibaca.
 */

const MAKS_RINGKASAN = 300;
const MAKS_DAFTAR = 100;

/** Teks keluhan tanpa nomor identitas, spasi dirapikan, muat di kolom ringkasan. */
export function ringkas(teks) {
  const bersih = samarkanNomorIdentitas(teks).replace(/\s+/g, ' ').trim();
  return bersih.length > MAKS_RINGKASAN ? `${bersih.slice(0, MAKS_RINGKASAN - 1)}…` : bersih;
}

/**
 * Membuat eskalasi dari satu percakapan ber-intent keluhan. Aman dipanggil ulang: satu percakapan
 * hanya punya satu eskalasi, dan yang sudah ditindaklanjuti tidak kembali menjadi baru.
 * TODO(menunggu Danillah): dipanggil POST /asisten/chat setelah anggota menekan "Teruskan ke Pengurus",
 * bukan otomatis (keputusan PR #47).
 * @param {import('@prisma/client').Prisma.TransactionClient} tx transaksi yang menyimpan percakapannya
 * @param {number} percakapanId
 * @param {string} keluhan teks keluhan anggota
 */
export function buatEskalasi(tx, percakapanId, keluhan) {
  return tx.eskalasi.upsert({
    where: { percakapan_id: percakapanId },
    update: {},
    create: { percakapan_id: percakapanId, ringkasan: ringkas(keluhan), status: 'baru' },
    select: { id: true, status: true },
  });
}

const PILIH = {
  id: true,
  ringkasan: true,
  status: true,
  ditangani_pada: true,
  penangan: { select: { username: true } },
  percakapan: {
    select: {
      pertanyaan: true,
      jawaban: true,
      dibuat_pada: true,
      anggota: { select: { kode_anggota: true, nama_sesuai_ktp: true } },
    },
  },
};

const keJson = ({ penangan, percakapan: p, ringkasan, ...e }) => ({
  ...e,
  ringkasan: samarkanNomorIdentitas(ringkasan),
  pertanyaan: samarkanNomorIdentitas(p.pertanyaan),
  jawaban: samarkanNomorIdentitas(p.jawaban),
  dibuat_pada: p.dibuat_pada,
  anggota: { kode_anggota: p.anggota.kode_anggota, nama: p.anggota.nama_sesuai_ktp },
  ditangani_oleh: penangan?.username ?? null,
});

/**
 * Daftar keluhan per status: yang baru terlama dulu, yang sudah ditindaklanjuti terbaru dulu.
 * shortcut: paling banyak 100 baris; tambah halaman bila keluhan sudah sebanyak itu.
 * @param {{ status: 'baru'|'ditindaklanjuti' }} query
 */
export async function daftarEskalasi({ status }) {
  const baris = await prisma.eskalasi.findMany({
    where: { status },
    orderBy: status === 'baru' ? { id: 'asc' } : [{ ditangani_pada: 'desc' }, { id: 'desc' }],
    take: MAKS_DAFTAR,
    select: PILIH,
  });
  return baris.map(keJson);
}

/**
 * Menandai keluhan sudah ditindaklanjuti.
 * @param {number} penggunaId pengurus yang menangani
 * @throws {AppError} 404 tidak ada, 409 sudah ditindaklanjuti
 */
export async function tandaiDitindaklanjuti(penggunaId, id) {
  // Syarat status di WHERE: dua pengurus menekan bersamaan → hanya satu yang tercatat.
  const { count } = await prisma.eskalasi.updateMany({
    where: { id, status: 'baru' },
    data: { status: 'ditindaklanjuti', ditangani_oleh: penggunaId, ditangani_pada: new Date() },
  });
  const e = await prisma.eskalasi.findUnique({ where: { id }, select: PILIH });
  if (!e) throw AppError.notFound('Keluhan tidak ditemukan.');
  if (count === 0) throw AppError.conflict('Keluhan ini sudah ditindaklanjuti.');
  return keJson(e);
}
