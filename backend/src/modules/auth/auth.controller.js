import { loginPengguna, profilSaya, ubahKataSandi } from './auth.service.js';

export async function postLogin(req, res, next) {
  try {
    const hasil = await loginPengguna(req.body, req.ip ?? '');
    res.json(hasil);
  } catch (err) {
    next(err);
  }
}

export async function getSaya(req, res, next) {
  try {
    const hasil = await profilSaya(req.user.id);
    res.json({ data: hasil });
  } catch (err) {
    next(err);
  }
}

export async function patchKataSandi(req, res, next) {
  try {
    const hasil = await ubahKataSandi(req.user.id, req.body);
    res.json(hasil);
  } catch (err) {
    next(err);
  }
}
