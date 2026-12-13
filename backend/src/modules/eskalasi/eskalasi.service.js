import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { samarkanNomorIdentitas } from '../../utils/samarkan.js';
import { kirimNotifikasi } from '../notifikasi/notifikasi.service.js';

/**
 * Pesan Anggota: saat asisten tidak bisa menjawab, anggota mengobrol langsung dengan pengurus (FR-29).
 * Modul: eskalasi · Penanggung jawab: Hafizh (sesi obrolan: Daniel)
 *
 * Satu sesi = satu baris Eskalasi: menunggu → aktif (pengurus membalas) → selesai (ditandai pengurus)
 * atau kedaluwarsa (lewat berakhir_pada). Sesi hanya bisa dibuka pada jam kerja dan paling lama
 * LAMA_SESI, tidak melewati jam tutup. Setelah sesi tertutup anggota kembali ke asisten.
 * NIK/nomor KTP disamarkan saat disimpan dan sekali lagi saat dibaca.
 */

export const JAM_BUKA = 7;
export const JAM_TUTUP = 19;
export const JAM_LAYANAN = '07.00–19.00 WIB';
const LAMA_SESI = 2 * 3600 * 1000;
const JAM = 3600 * 1000;
const WIB = 7 * JAM;
const TERBUKA = ['menunggu', 'aktif'];
const TERTUTUP = ['selesai', 'kedaluwarsa'];

const MAKS_RINGKASAN = 300;
const MAKS_DAFTAR = 100;

/** Teks tanpa nomor identitas, spasi dirapikan, muat di kolom ringkasan. */
export function ringkas(teks) {
  const bersih = samarkanNomorIdentitas(teks).replace(/\s+/g, ' ').trim();
  return bersih.length > MAKS_RINGKASAN ? `${bersih.slice(0, MAKS_RINGKASAN - 1)}…` : bersih;
}

/** Jam tutup (19.00 WIB) pada hari WIB yang sama dengan `waktu`. */
function jamTutup(waktu) {
  const wib = new Date(waktu.getTime() + WIB);
  return new Date(
    Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), wib.getUTCDate(), JAM_TUTUP) - WIB,
  );
}

/**
 * Apakah `waktu` di dalam jam kerja 07.00–19.00 WIB.
 * shortcut: hari libur belum dikenali (tidak ada data libur); tambah tabel libur bila PIC memintanya.
 */
export function dalamJamKerja(waktu = new Date()) {
  const jam = new Date(waktu.getTime() + WIB).getUTCHours();
  return jam >= JAM_BUKA && jam < JAM_TUTUP;
}

/** Akhir sesi: 2 jam sejak dibuka, tetapi tidak melewati jam tutup hari itu. */
export function akhirSesi(waktu = new Date()) {
  return new Date(Math.min(waktu.getTime() + LAMA_SESI, jamTutup(waktu).getTime()));
}

/**
 * Sesi terbuka yang lewat berakhir_pada → kedaluwarsa. Dipanggil sebelum sesi dibaca, jadi tanpa cron.
 * @param {object} where saringan tambahan, mis. { anggota_id } atau { id }
 */
export function tutupKedaluwarsa(where = {}) {
  return prisma.eskalasi.updateMany({
    where: { ...where, status: { in: TERBUKA }, berakhir_pada: { lte: new Date() } },
    data: { status: 'kedaluwarsa' },
  });
}

const PESAN = {
  orderBy: { id: 'asc' },
  select: {
    id: true,
    dari: true,
    isi: true,
    dibuat_pada: true,
    pengirim: { select: { username: true } },
  },
};

const PILIH = {
  id: true,
  ringkasan: true,
  status: true,
  dibuka_pada: true,
  berakhir_pada: true,
  ditangani_pada: true,
  penangan: { select: { username: true } },
  anggota: { select: { kode_anggota: true, nama_sesuai_ktp: true } },
  percakapan: { select: { pertanyaan: true, jawaban: true } },
};

const keJsonPesan = (p) => ({
  id: p.id,
  dari: p.dari,
  isi: samarkanNomorIdentitas(p.isi),
  dibuat_pada: p.dibuat_pada,
  // Nama akun pengurus saja; anggota tidak perlu namanya sendiri.
  pengirim: p.dari === 'pengurus' ? p.pengirim.username : null,
});

const keJson = ({ penangan, percakapan, anggota, ringkasan, pesan, ...e }) => ({
  ...e,
  ringkasan: samarkanNomorIdentitas(ringkasan),
  anggota: { kode_anggota: anggota.kode_anggota, nama: anggota.nama_sesuai_ktp },
  // Percakapan asisten yang memicu sesi (null bila dibuka tanpa pertanyaan ke asisten).
  asisten: percakapan
    ? {
        pertanyaan: samarkanNomorIdentitas(percakapan.pertanyaan),
        jawaban: samarkanNomorIdentitas(percakapan.jawaban),
      }
    : null,
  ditangani_oleh: penangan?.username ?? null,
  ...(pesan && { pesan: pesan.map(keJsonPesan) }),
});

const sesiTidakAda = () => AppError.notFound('Sesi pesan tidak ditemukan.');
const sudahTertutup = () =>
  AppError.conflict('Sesi ini sudah berakhir. Anggota kembali dilayani asisten.');

// ---------------------------------------------------------------------------
// Sisi anggota (dipanggil dari modul asisten)
// ---------------------------------------------------------------------------

/**
 * Membuka sesi dengan pengurus, atau menambah pesan ke sesi yang masih terbuka.
 * @param {{ id: number, pengguna_id: number }} anggota
 * @param {{ percakapanId?: number|null, isi: string }} isian pesan pertama anggota
 * @throws {AppError} 409 di luar jam kerja
 */
export async function bukaSesi(anggota, { percakapanId = null, isi }) {
  const sekarang = new Date();
  if (!dalamJamKerja(sekarang)) {
    throw AppError.conflict(
      `Pengurus hanya bisa membalas pada jam kerja ${JAM_LAYANAN}. Silakan coba lagi nanti.`,
    );
  }
  const teks = samarkanNomorIdentitas(isi).trim();
  await tutupKedaluwarsa({ anggota_id: anggota.id });
  try {
    const id = await prisma.$transaction(async (tx) => {
      const ada = await tx.eskalasi.findFirst({
        where: { anggota_id: anggota.id, status: { in: TERBUKA } },
        select: { id: true },
      });
      const sesi =
        ada ??
        (await tx.eskalasi.create({
          data: {
            anggota_id: anggota.id,
            percakapan_id: percakapanId,
            ringkasan: ringkas(teks),
            status: 'menunggu',
            dibuka_pada: sekarang,
            berakhir_pada: akhirSesi(sekarang),
          },
          select: { id: true },
        }));
      await tx.pesanEskalasi.create({
        data: {
          eskalasi_id: sesi.id,
          pengirim_id: anggota.pengguna_id,
          dari: 'anggota',
          isi: teks,
        },
      });
      return sesi.id;
    });
    return ambilSesi({ id });
  } catch (err) {
    // Dua klik bersamaan: index unik "satu sesi terbuka per anggota" menolak yang kedua.
    if (err.code === 'P2002') throw AppError.conflict('Sesi dengan Pengurus sudah dibuka.');
    throw err;
  }
}

async function ambilSesi(where) {
  const e = await prisma.eskalasi.findFirst({
    where,
    orderBy: { id: 'desc' },
    select: { ...PILIH, pesan: PESAN },
  });
  return e && keJson(e);
}

/**
 * Sesi terakhir anggota (terbuka atau yang sudah tertutup) beserta pesannya, untuk dipantau
 * halaman asisten. null bila belum pernah membuka sesi.
 * @param {number} anggotaId
 */
export async function sesiAnggota(anggotaId) {
  await tutupKedaluwarsa({ anggota_id: anggotaId });
  return {
    sesi: await ambilSesi({ anggota_id: anggotaId }),
    jam_kerja: dalamJamKerja(),
    jam_layanan: JAM_LAYANAN,
  };
}

/**
 * Pesan lanjutan anggota pada sesi yang masih terbuka.
 * @param {{ id: number, pengguna_id: number }} anggota
 * @throws {AppError} 409 bila tidak ada sesi terbuka
 */
export async function pesanAnggota(anggota, isi) {
  await tutupKedaluwarsa({ anggota_id: anggota.id });
  const sesi = await prisma.eskalasi.findFirst({
    where: { anggota_id: anggota.id, status: { in: TERBUKA } },
    select: { id: true },
  });
  if (!sesi) throw sudahTertutup();
  await prisma.pesanEskalasi.create({
    data: {
      eskalasi_id: sesi.id,
      pengirim_id: anggota.pengguna_id,
      dari: 'anggota',
      isi: samarkanNomorIdentitas(isi).trim(),
    },
  });
  return ambilSesi({ id: sesi.id });
}

// ---------------------------------------------------------------------------
// Sisi pengurus
// ---------------------------------------------------------------------------

/**
 * Daftar sesi: terbuka = menunggu dulu lalu terlama dibuka; selesai = terbaru dulu.
 * Tanpa `page` paling banyak 100 baris (sesi terbuka hanya sedikit karena dibatasi jam kerja);
 * dengan `page` → 20 per halaman + meta, seperti Pemantauan (dipakai tab Selesai).
 * @param {{ status: 'terbuka'|'selesai', page?: number, limit?: number }} query
 */
export async function daftarEskalasi({ status, page, limit = 20 }) {
  await tutupKedaluwarsa();
  const terbuka = status === 'terbuka';
  const where = { status: { in: terbuka ? TERBUKA : TERTUTUP } };
  const cari = (lain) =>
    prisma.eskalasi.findMany({
      where,
      orderBy: terbuka ? [{ status: 'desc' }, { id: 'asc' }] : { id: 'desc' },
      select: { ...PILIH, pesan: { ...PESAN, orderBy: { id: 'desc' }, take: 1 } },
      ...lain,
    });
  const keBaris = (baris) =>
    baris.map(({ pesan, ...e }) => ({
      ...keJson(e),
      pesan_terakhir: pesan[0] ? keJsonPesan(pesan[0]) : null,
    }));
  if (!page) return keBaris(await cari({ take: MAKS_DAFTAR }));
  const [baris, total] = await Promise.all([
    cari({ skip: (page - 1) * limit, take: limit }),
    prisma.eskalasi.count({ where }),
  ]);
  return {
    data: keBaris(baris),
    meta: { page, limit, total, total_halaman: Math.max(1, Math.ceil(total / limit)) },
  };
}

/** Satu sesi beserta seluruh pesannya. @throws {AppError} 404 */
export async function detailEskalasi(id) {
  await tutupKedaluwarsa({ id });
  const e = await ambilSesi({ id });
  if (!e) throw sesiTidakAda();
  return e;
}

/**
 * Pengurus membalas. Balasan pertama mengubah sesi menjadi aktif dan memberi tahu anggota.
 * @throws {AppError} 404 tidak ada, 409 sesi sudah tertutup
 */
export async function balasEskalasi(penggunaId, id, isi) {
  await tutupKedaluwarsa({ id });
  const pertama = await prisma.$transaction(async (tx) => {
    // Syarat status di WHERE: sesi yang baru saja ditutup tidak bisa dibalas.
    const { count: baru } = await tx.eskalasi.updateMany({
      where: { id, status: 'menunggu' },
      data: { status: 'aktif', ditangani_oleh: penggunaId, ditangani_pada: new Date() },
    });
    if (!baru) {
      const aktif = await tx.eskalasi.count({ where: { id, status: 'aktif' } });
      if (!aktif) {
        const ada = await tx.eskalasi.count({ where: { id } });
        throw ada ? sudahTertutup() : sesiTidakAda();
      }
    }
    await tx.pesanEskalasi.create({
      data: {
        eskalasi_id: id,
        pengirim_id: penggunaId,
        dari: 'pengurus',
        isi: samarkanNomorIdentitas(isi).trim(),
      },
    });
    return baru === 1;
  });
  if (pertama) await kirimNotifikasi('pesan_pengurus', id);
  return ambilSesi({ id });
}

/**
 * Pengurus menandai pertanyaan sudah terjawab; anggota kembali ke asisten.
 * @throws {AppError} 404 tidak ada, 409 sudah tertutup
 */
export async function tandaiSelesai(penggunaId, id) {
  await tutupKedaluwarsa({ id });
  const { count } = await prisma.eskalasi.updateMany({
    where: { id, status: { in: TERBUKA } },
    data: { status: 'selesai', ditangani_oleh: penggunaId, ditangani_pada: new Date() },
  });
  const e = await ambilSesi({ id });
  if (!e) throw sesiTidakAda();
  if (count === 0) throw sudahTertutup();
  return e;
}
