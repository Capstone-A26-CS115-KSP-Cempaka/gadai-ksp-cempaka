import {
  kirimPesanPengurus,
  sesiPengurusSaya,
  tanyaAsisten,
  teruskanKePengurus,
} from './asisten.service.js';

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
    res.json({ data: await teruskanKePengurus(req.user.id, req.body) });
  } catch (err) {
    next(err);
  }
}

export async function getPesanPengurus(req, res, next) {
  try {
    res.json({ data: await sesiPengurusSaya(req.user.id) });
  } catch (err) {
    next(err);
  }
}

export async function postPesanPengurus(req, res, next) {
  try {
    res.json({ data: await kirimPesanPengurus(req.user.id, req.body.isi) });
  } catch (err) {
    next(err);
  }
}
