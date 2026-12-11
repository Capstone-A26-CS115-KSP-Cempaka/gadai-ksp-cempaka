import { prisma } from '../../lib/prisma.js';

/**
 * Menulis satu baris jejak audit (FR-31): siapa, kapan, apa, nilai lama/baru.
 * @param {{ pelakuId: number|null, ip?: string, entitas: string, entitasId: number, aksi: string,
 *   lama?: object|null, baru?: object|null }} isi
 * @param {object} [db] klien Prisma atau `tx` di dalam transaksi
 */
export const tulisAudit = ({ pelakuId, ip, entitas, entitasId, aksi, lama, baru }, db = prisma) =>
  db.jejakAudit.create({
    data: {
      entitas,
      entitas_id: entitasId,
      aksi,
      nilai_lama: lama == null ? null : JSON.stringify(lama),
      nilai_baru: baru == null ? null : JSON.stringify(baru),
      pelaku_id: pelakuId,
      ip: ip ?? '',
    },
  });
