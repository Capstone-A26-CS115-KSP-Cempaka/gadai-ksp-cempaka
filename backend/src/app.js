import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from './config/env.js';
import v1Routes from './routes/v1/index.js';
import { notFound, errorHandler } from './middlewares/errorHandler.js';

const dirname = path.dirname(fileURLToPath(import.meta.url));
const openapiCandidates = [
  path.join(dirname, '../../docs/openapi.yaml'),
  path.join(dirname, '../docs/openapi.yaml'),
  path.join(dirname, '../backend/docs/openapi.yaml'),
  path.resolve(process.cwd(), 'docs/openapi.yaml'),
  path.resolve(process.cwd(), 'backend/docs/openapi.yaml'),
];
const openapiPath = openapiCandidates.find((p) => fs.existsSync(p));
const openapi = openapiPath
  ? YAML.parse(fs.readFileSync(openapiPath, 'utf8'))
  : {
      openapi: '3.0.0',
      info: { title: 'Gadai KSP Cempaka API', version: '0.1.0' },
      paths: {},
    };

export function createApp() {
  const app = express();

  app.set('trust proxy', 1); // Railway/Render berada di balik proxy
  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigins, // hanya domain front-end yang diizinkan
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(
    '/api',
    rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 300,
      standardHeaders: true,
      legacyHeaders: false,
      // Hanya aksi tulis yang dihitung: GET (buka halaman, foto berkas, polling notifikasi) tidak boleh
      // mengunci pemakai biasa. Obrolan asisten punya batas sendiri.
      skip: (req) => req.method === 'GET' || req.path === '/v1/asisten/chat',
      message: {
        error: {
          code: 'TERLALU_BANYAK',
          message: 'Terlalu banyak permintaan dari perangkat ini. Coba lagi dalam 15 menit.',
        },
      },
    }),
  );

  // Health check root agar URL utama Railway tidak mengembalikan 404
  app.get('/', (_req, res) => {
    res.json({ status: 'ok', service: 'gadai-ksp-cempaka-backend' });
  });

  app.use(
    '/api/docs',
    (_req, res, next) => {
      res.removeHeader('Content-Security-Policy');
      next();
    },
    swaggerUi.serve,
    swaggerUi.setup(openapi, { explorer: true }),
  );
  app.use('/api/v1', v1Routes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}