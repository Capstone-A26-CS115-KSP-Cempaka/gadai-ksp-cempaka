import { ambilBerkasPrivat } from './berkas.service.js';

export async function getBerkasById(req, res, next) {
  try {
    const berkas = await ambilBerkasPrivat(req.validated.params.id);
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