import { lihatNik, loginPengguna, profilSaya, ubahKataSandi } from './auth.service.js';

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

/** POST /api/v1/auth/saya/nik {pin}: NIK lengkap anggota setelah PIN benar (Figma SA-61). */
export async function postLihatNik(req, res, next) {
  try {
    res.json({ data: await lihatNik(req.user.id, req.body.pin, req.ip ?? '') });
  } catch (err) {
    next(err);
  }
}
