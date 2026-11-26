import { Router } from 'express';
import { requireActiveMember, requireAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { postChat, postTeruskan } from './asisten.controller.js';
import { chatBody, teruskanBody } from './asisten.validation.js';

/**
 * Modul: asisten · Penanggung jawab: Hafizh · FR-26, FR-27, FR-29
 *   POST /api/v1/asisten/chat      (anggota aktif) { sesi_id, pesan }
 *        -> { percakapan_id, jawaban, intent, sumber, fallback }; diteruskan ke ai-service
 *   POST /api/v1/asisten/teruskan  (anggota aktif) { percakapan_id } -> eskalasi keluhan ke pengurus
 */
const router = Router();

router.use(requireAuth, requireRole('anggota'), requireActiveMember);

router.post('/chat', validate({ body: chatBody }), postChat);
router.post('/teruskan', validate({ body: teruskanBody }), postTeruskan);

export default router;
