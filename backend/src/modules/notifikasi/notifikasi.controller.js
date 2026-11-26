import { daftarNotifikasi, tandaiDibaca, tandaiSemuaDibaca } from './notifikasi.service.js';

/** Controller notifikasi (FR-38). Penanggung jawab: Hafizh. */

/** GET /api/v1/notifikasi */
export async function getDaftar(req, res, next) {
  try {
    res.json(await daftarNotifikasi(req.user));
  } catch (err) {
    next(err);
  }
}

/** PATCH /api/v1/notifikasi/:id/dibaca */
export async function patchDibaca(req, res, next) {
  try {
    res.json(await tandaiDibaca(req.user.id, req.validated.params.id));
  } catch (err) {
    next(err);
  }
}

/** PATCH /api/v1/notifikasi/dibaca */
export async function patchSemuaDibaca(req, res, next) {
  try {
    res.json(await tandaiSemuaDibaca(req.user.id));
  } catch (err) {
    next(err);
  }
}
