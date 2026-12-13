import {
  daftarAnggota,
  detailAnggota,
  profilAnggota,
  riwayatAnggota,
  ubahStatusAnggota,
  verifikasiAnggota,
} from './anggota.service.js';
import { kirimNotifikasi } from '../notifikasi/notifikasi.service.js';

// Data pribadi dari KTP tidak dikirim ke pemilik (PRD 2.1: tanpa NIK/KTP).
const KOLOM_PRIBADI = ['nik_tersamar', 'ktp_berkas_id', 'alamat', 'nomor_telepon'];
const untukPeran = (req, a) =>
  req.user.peran === 'pemilik'
    ? Object.fromEntries(Object.entries(a).filter(([k]) => !KOLOM_PRIBADI.includes(k)))
    : a;

export async function getDaftar(req, res, next) {
  try {
    const hasil = await daftarAnggota(req.validated.query);
    // Dengan ?page= → { data, meta }; tanpa → semua baris.
    const { data, meta } = Array.isArray(hasil) ? { data: hasil } : hasil;
    res.json({ data: data.map((a) => untukPeran(req, a)), ...(meta && { meta }) });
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
    const semuaGadai = req.user.peran === 'pemilik';
    res.json({
      data: untukPeran(req, await profilAnggota(req.validated.params.id, { semuaGadai })),
    });
  } catch (err) {
    next(err);
  }
}

/** GET /api/v1/anggota/:id/riwayat (pengurus) */
export async function getRiwayat(req, res, next) {
  try {
    res.json(await riwayatAnggota(req.validated.params.id, req.validated.query));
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

/** PATCH /api/v1/anggota/:id/status {status_akun:'aktif'|'nonaktif', alasan} (BR-14) */
export async function patchStatus(req, res, next) {
  try {
    const data = await ubahStatusAnggota(req.validated.params.id, req.body, {
      id: req.user.id,
      ip: req.ip,
    });
    res.json({ data });
  } catch (err) {
    next(err);
  }
}
