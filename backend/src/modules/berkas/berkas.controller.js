import { tulisAudit } from '../jejak-audit/jejak-audit.catat.js';
import { ambilBerkasPrivat } from './berkas.service.js';

export async function getBerkasById(req, res, next) {
  try {
    const berkas = await ambilBerkasPrivat(req.validated.params.id);
    // FR-43/FR-46: setiap akses pengurus ke KTP dicatat.
    await tulisAudit({
      pelakuId: req.user.id,
      ip: req.ip,
      entitas: 'Berkas',
      entitasId: berkas.id,
      aksi: 'akses_berkas',
      baru: { jenis: berkas.entitas },
    });
    res.set({
      'Content-Type': berkas.mime,
      'Content-Length': berkas.ukuran,
      'Content-Disposition': `inline; filename="ktp-${berkas.id}"`,
      'Cache-Control': 'no-store, no-cache, must-revalidate, private',
      'X-Content-Type-Options': 'nosniff',
    });
    res.send(berkas.buffer);
  } catch (err) {
    next(err);
  }
}
