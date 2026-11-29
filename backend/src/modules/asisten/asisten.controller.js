import { tanyaAsisten, teruskanKeluhan } from './asisten.service.js';

/** Controller asisten anggota (FR-26, FR-27, FR-29). Modul: asisten · Penanggung jawab: Hafizh */

export async function postChat(req, res, next) {
  try {
    res.json(await tanyaAsisten(req.user.id, req.body));
  } catch (err) {
    next(err);
  }
}

export async function postTeruskan(req, res, next) {
  try {
    res.json({ data: await teruskanKeluhan(req.user.id, req.body.percakapan_id) });
  } catch (err) {
    next(err);
  }
}
