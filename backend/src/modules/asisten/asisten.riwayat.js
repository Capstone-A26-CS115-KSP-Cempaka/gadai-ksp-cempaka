import Joi from 'joi';
import { prisma } from '../../lib/prisma.js';

/**
 * Riwayat percakapan asisten untuk pengurus (FR-30): satu baris per pesan anggota.
 * Pertanyaan sudah disamarkan saat disimpan (NIK → [nomor disamarkan]); tanpa NIK/KTP/foto.
 */

export const PER_HALAMAN = 20;

export const riwayatQuery = Joi.object({
  cari: Joi.string().trim().max(60).allow(''),
  status: Joi.string().valid('ok', 'fallback', 'galat'),
  halaman: Joi.number().integer().min(1).max(10000).default(1),
});

/**
 * @param {{ cari?: string, status?: string, halaman?: number }} q cari = kode/nama anggota atau isi pertanyaan
 */
export async function riwayatPercakapan({ cari, status, halaman = 1 }) {
  const where = {
    ...(status && { status }),
    ...(cari && {
      OR: [
        { pertanyaan: { contains: cari } },
        { anggota: { kode_anggota: { contains: cari } } },
        { anggota: { nama_sesuai_ktp: { contains: cari } } },
      ],
    }),
  };
  const [baris, total] = await Promise.all([
    prisma.percakapanAsisten.findMany({
      where,
      orderBy: { dibuat_pada: 'desc' },
      skip: (halaman - 1) * PER_HALAMAN,
      take: PER_HALAMAN,
      select: {
        id: true,
        sesi_id: true,
        pertanyaan: true,
        jawaban: true,
        intent: true,
        keyakinan: true,
        sumber: true,
        status: true,
        dibuat_pada: true,
        anggota: { select: { kode_anggota: true, nama_sesuai_ktp: true } },
      },
    }),
    prisma.percakapanAsisten.count({ where }),
  ]);
  return {
    total,
    halaman,
    per_halaman: PER_HALAMAN,
    percakapan: baris.map((b) => ({ ...b, keyakinan: Number(b.keyakinan) })),
  };
}

/** GET /api/v1/asisten/riwayat (pengurus) */
export async function getRiwayat(req, res, next) {
  try {
    res.json({ data: await riwayatPercakapan(req.validated.query) });
  } catch (err) {
    next(err);
  }
}
