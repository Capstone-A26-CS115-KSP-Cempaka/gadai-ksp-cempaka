import { Router } from 'express';
import { requireActiveMember, requireAuth, requireRole } from '../../middlewares/auth.js';
import { upload } from '../../middlewares/upload.js';
import { validate } from '../../middlewares/validate.js';
import {
  getPesanPengurus,
  postChat,
  postPesanPengurus,
  postTeruskan,
} from './asisten.controller.js';
import { MAKS_FOTO, chatBody, pesanBody, teruskanBody } from './asisten.validation.js';

/**
 * Modul: asisten · Penanggung jawab: Hafizh · FR-26, FR-27, FR-29
 *   POST /api/v1/asisten/chat      (anggota aktif) { sesi_id, pesan } JSON, atau multipart + foto
 *        (opsional, maks 2 foto JPG/PNG @2 MB; diteruskan ke ai-service, tidak disimpan)
 *        -> { percakapan_id, jawaban, intent, sumber, fallback }; diteruskan ke ai-service
 *   POST /api/v1/asisten/teruskan  (anggota aktif) { percakapan_id? , pesan? } -> buka sesi Pesan Anggota
 *        (jam kerja 07.00–19.00 WIB, maks 2 jam; 409 di luar jam kerja)
 *   GET  /api/v1/asisten/pesan-pengurus  (anggota aktif) -> { sesi, jam_kerja, jam_layanan }
 *   POST /api/v1/asisten/pesan-pengurus  (anggota aktif) { isi } -> pesan lanjutan; 409 bila sesi tertutup
 */
const router = Router();

router.use(requireAuth, requireRole('anggota'), requireActiveMember);

router.post('/chat', upload.array('foto', MAKS_FOTO), validate({ body: chatBody }), postChat);
router.post('/teruskan', validate({ body: teruskanBody }), postTeruskan);
router.get('/pesan-pengurus', getPesanPengurus);
router.post('/pesan-pengurus', validate({ body: pesanBody }), postPesanPengurus);

export default router;
