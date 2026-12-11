import { prisma } from '../../lib/prisma.js';
import { AppError } from '../../utils/AppError.js';
import { decryptBuffer } from '../../utils/crypto.js';

/**
 * Mengambil dan mendekripsi berkas privat (foto KTP) dari database.
 * Hanya untuk diakses Pengurus melalui endpoint terproteksi.
 */
export async function ambilBerkasPrivat(id) {
  const berkas = await prisma.berkas.findUnique({
    where: { id },
    select: {
      id: true,
      entitas: true,
      mime: true,
      ukuran: true,
      isi: true,
    },
  });

  if (!berkas) {
    throw AppError.notFound('Berkas tidak ditemukan.');
  }

  let bufferAsli;
  try {
    bufferAsli = decryptBuffer(Buffer.from(berkas.isi));
  } catch {
    throw new AppError(500, 'KESALAHAN_SERVER', 'Gagal mendekripsi berkas.');
  }

  return {
    id: berkas.id,
    entitas: berkas.entitas,
    mime: berkas.mime,
    ukuran: bufferAsli.length,
    buffer: bufferAsli,
  };
}
