/**
 * Mengisi basis data dengan katalog barang, parameter gadai, dan akun demo.
 * Modul: seed · Penanggung jawab: Hafizh
 *
 * Jalankan dari folder backend: `npm run db:seed` (setelah `npx prisma migrate deploy`).
 * Hanya menambah yang belum ada; data yang sudah ada (termasuk yang diubah Pengurus)
 * tidak ditimpa, jadi aman dijalankan ulang.
 */
import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import { prisma } from '../src/lib/prisma.js';
import { encryptBuffer, hashNik } from '../src/utils/crypto.js';
import { awalanKode, kodeBerikutnya } from '../src/utils/kodeDokumen.js';
import { samarkanNik } from '../src/modules/pendaftaran/pendaftaran.service.js';
import { AKUN_DEMO, JENIS_BARANG, PARAMETER_GADAI, REKENING_KOPERASI } from './seed-data.js';

// Gambar PNG 1×1 piksel sebagai pengganti foto KTP akun demo (bukan KTP asli).
const KTP_CONTOH = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

/** Nomor berikutnya untuk kolom kode (DF-/AG-) di bulan berjalan. */
async function kodeBaru(db, jenis, kolom) {
  const awalan = awalanKode(jenis);
  const terakhir = await db.anggota.findFirst({
    where: { [kolom]: { startsWith: awalan } },
    orderBy: { [kolom]: 'desc' },
    select: { [kolom]: true },
  });
  return kodeBerikutnya(awalan, terakhir?.[kolom] ?? null);
}

/** Mengisi jenis barang dan mereknya; baris yang sudah ada tidak diubah. */
async function seedKatalog() {
  for (const jenis of JENIS_BARANG) {
    const { id } = await prisma.jenisBarang.upsert({
      where: { nama: jenis.nama },
      update: {},
      create: {
        nama: jenis.nama,
        satuan: jenis.satuan,
        persen_pinjaman_maks: jenis.persen,
        dokumen_wajib: jenis.dokumen,
        pakai_tahun: jenis.pakaiTahun,
        batas_umur_tahun: jenis.batasUmur,
      },
    });
    for (const [nama, nilai] of jenis.merek) {
      await prisma.merekBarang.upsert({
        where: { jenis_barang_id_nama: { jenis_barang_id: id, nama } },
        update: {},
        create: { jenis_barang_id: id, nama, nilai_acuan: BigInt(nilai) },
      });
    }
  }
}

/** @returns {Promise<Record<string, number>>} id Pengguna per username */
async function seedPengguna(passwordHash) {
  const idPengguna = {};
  for (const akun of AKUN_DEMO) {
    const { id } = await prisma.pengguna.upsert({
      where: { username: akun.username },
      update: {},
      create: { username: akun.username, password_hash: passwordHash, peran: akun.peran },
    });
    idPengguna[akun.username] = id;
  }
  return idPengguna;
}

/** Mengisi parameter gadai bawaan (FR-05); nilai yang sudah diubah pengurus tidak ditimpa. */
async function seedParameter(pengurusId) {
  for (const [kunci, nilai] of Object.entries(PARAMETER_GADAI)) {
    await prisma.parameterGadai.upsert({
      where: { kunci },
      update: {},
      create: { kunci, nilai, diubah_oleh: pengurusId },
    });
  }
}

/** Mengisi rekening tujuan transfer CONTOH; yang sudah ada (termasuk yang dinonaktifkan) tidak ditimpa. */
async function seedRekening() {
  for (const { nama_bank, nomor_rekening, atas_nama } of REKENING_KOPERASI) {
    await prisma.rekeningKoperasi.upsert({
      where: { nama_bank_nomor_rekening: { nama_bank, nomor_rekening } },
      update: {},
      create: { nama_bank, nomor_rekening, atas_nama },
    });
  }
}

/** Membuat data anggota untuk akun demo beserta berkas KTP CONTOH; yang sudah ada dilewati. */
async function seedAnggota(idPengguna, pengurusId) {
  for (const { username, anggota: a } of AKUN_DEMO.filter((akun) => akun.anggota)) {
    const penggunaId = idPengguna[username];
    if (await prisma.anggota.findUnique({ where: { pengguna_id: penggunaId } })) continue;

    // Berkas, anggota, dan tautan berkas dalam satu transaksi: bila gagal di tengah,
    // tidak ada berkas KTP yatim yang tertinggal.
    await prisma.$transaction(async (tx) => {
      // Tiap anggota demo diberi berkas KTP contoh sendiri (ktp_berkas_id unik bila terisi).
      const berkas = await tx.berkas.create({
        data: {
          entitas: 'ktp',
          entitas_id: 0,
          nama_acak: crypto.randomBytes(16).toString('hex'),
          mime: 'image/png',
          ukuran: KTP_CONTOH.length,
          isi: encryptBuffer(KTP_CONTOH),
          sha256: crypto.createHash('sha256').update(KTP_CONTOH).digest('hex'),
        },
      });
      const sudahDiverifikasi = a.status !== 'menunggu';
      const { id } = await tx.anggota.create({
        data: {
          pengguna_id: penggunaId,
          kode_pendaftaran: await kodeBaru(tx, 'DF', 'kode_pendaftaran'),
          kode_anggota: a.status === 'aktif' ? await kodeBaru(tx, 'AG', 'kode_anggota') : null,
          nama_sesuai_ktp: a.nama,
          alamat: a.alamat,
          nomor_telepon: a.telepon,
          nik_hmac: Buffer.from(hashNik(a.nik), 'hex'),
          nik_tersamar: samarkanNik(a.nik),
          ktp_berkas_id: berkas.id,
          status_akun: a.status,
          alasan_tolak: a.alasanTolak ?? null,
          diverifikasi_oleh: sudahDiverifikasi ? pengurusId : null,
          diverifikasi_pada: sudahDiverifikasi ? new Date() : null,
        },
      });
      await tx.berkas.update({ where: { id: berkas.id }, data: { entitas_id: id } });
    });
  }
}

/** Menjalankan semua seed berurutan; berhenti bila SEED_DEMO_PASSWORD belum diisi. */
async function main() {
  const password = process.env.SEED_DEMO_PASSWORD;
  if (!password || password.length < 8) {
    throw new Error('Isi SEED_DEMO_PASSWORD (minimal 8 karakter) di file .env sebelum seed.');
  }

  await seedKatalog();
  const idPengguna = await seedPengguna(await bcrypt.hash(password, 10));
  await seedParameter(idPengguna.pengurus01);
  await seedRekening();
  await seedAnggota(idPengguna, idPengguna.pengurus01);

  const [jenis, merek, akun] = await Promise.all([
    prisma.jenisBarang.count(),
    prisma.merekBarang.count(),
    prisma.pengguna.count({ where: { username: { in: AKUN_DEMO.map((a) => a.username) } } }),
  ]);
  console.log(`Seed selesai: ${jenis} jenis barang, ${merek} merek, ${akun} akun demo.`);
}

try {
  await main();
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
