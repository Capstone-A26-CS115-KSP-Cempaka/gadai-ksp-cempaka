import { Router } from 'express';
import { getHealth } from './health.controller.js';

// Contoh modul paling sederhana: GET /api/v1/health
const router = Router();

router.get('/', getHealth);

export default router;
