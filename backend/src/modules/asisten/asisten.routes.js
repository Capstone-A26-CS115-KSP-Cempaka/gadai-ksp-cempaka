import { Router } from 'express';
import rateLimit from 'express-rate-limit';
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
import { getRiwayat, riwayatQuery } from './asisten.riwayat.js';

/**
 * Modul: asisten · Penanggung jawab: Hafizh · FR-26, FR-27, FR-29
 *   POST /api/v1/asisten/chat      (anggota aktif) { sesi_id, pesan } JSON, atau multipart + foto
 *        (opsional, maks 2 foto JPG/PNG @2 MB; diteruskan ke ai-service, tidak disimpan)
 *        -> { percakapan_id, jawaban, intent, sumber, fallback }; diteruskan ke ai-service.
 *        ai-service mati/lambat -> 503 LAYANAN_AI_GAGAL (jawaban sibuk; percakapan tercatat status fallback)
 *   POST /api/v1/asisten/teruskan  (anggota aktif) { percakapan_id? , pesan? } -> buka sesi Pesan Anggota
 *        (jam kerja 07.00–19.00 WIB, maks 2 jam; 409 di luar jam kerja)
 *   GET  /api/v1/asisten/pesan-pengurus  (anggota aktif) -> { sesi, jam_kerja, jam_layanan }
 *   POST /api/v1/asisten/pesan-pengurus  (anggota aktif) { isi } -> pesan lanjutan; 409 bila sesi tertutup
 *   GET  /api/v1/asisten/riwayat?cari&status&halaman  (pengurus) -> riwayat percakapan (FR-30)
 */
const router = Router();

// Dipasang sebelum router.use di bawah supaya pengurus tidak terkena syarat peran anggota.
router.get(
  '/riwayat',
  requireAuth,
  requireRole('pengurus'),
  validate({ query: riwayatQuery }),
  getRiwayat,
);

router.use(requireAuth, requireRole('anggota'), requireActiveMember);

// Batas obrolan per akun, terpisah dari batas umum /api (yang melewati rute ini), supaya kirim
// pesan beruntun hanya menahan asisten, bukan seluruh aplikasi (NFR-09, TC-097).
const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `pengguna-${req.user.id}`,
  skip: () => process.env.NODE_ENV === 'test',
  message: {
    error: {
      code: 'TERLALU_BANYAK',
      message: 'Terlalu banyak pertanyaan dalam satu menit. Tunggu sebentar lalu coba lagi.',
    },
  },
});

router.post(
  '/chat',
  chatLimiter,
  upload.array('foto', MAKS_FOTO, `Maksimal ${MAKS_FOTO} foto sekali kirim.`),
  validate({ body: chatBody }),
  postChat,
);
router.post('/teruskan', validate({ body: teruskanBody }), postTeruskan);
router.get('/pesan-pengurus', getPesanPengurus);
router.post('/pesan-pengurus', validate({ body: pesanBody }), postPesanPengurus);

export default router;
