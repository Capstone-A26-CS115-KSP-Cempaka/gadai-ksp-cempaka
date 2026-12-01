import {
  daftarAnggota,
  detailAnggota,
  profilAnggota,
  verifikasiAnggota,
} from './anggota.service.js';
import { kirimNotifikasi } from '../notifikasi/notifikasi.service.js';

export async function getDaftar(req, res, next) {
  try {
    res.json({ data: await daftarAnggota(req.validated.query) });
  } catch (err) {
    next(err);
  }
}

export async function getDetail(req, res, next) {
  try {
    res.json({ data: await detailAnggota(req.validated.params.id) });
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/anggota/:id/profil (pengurus, Figma 23) */
export async function getProfil(req, res, next) {
  try {
    res.json({ data: await profilAnggota(req.validated.params.id) });
  } catch (err) {
    next(err);
  }
}

export async function patchVerifikasi(req, res, next) {
  try {
    const { id } = req.validated.params;
    const data = await verifikasiAnggota(id, req.body, req.user.id);
    await kirimNotifikasi(
      req.body.aksi === 'terima' ? 'pendaftaran_diterima' : 'pendaftaran_ditolak',
      id,
    );
    res.json({ data });
  } catch (err) {
    next(err);
  }
}
