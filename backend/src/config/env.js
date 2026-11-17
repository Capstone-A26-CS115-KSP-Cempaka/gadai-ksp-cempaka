import 'dotenv/config';
import Joi from 'joi';

// Semua variabel lingkungan dicek di sini, supaya server langsung berhenti
// dengan pesan jelas kalau ada yang lupa diisi di file .env.
const schema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  PORT: Joi.number().port().default(3000),
  DATABASE_URL: Joi.string().required(),
  JWT_SECRET: Joi.string().min(32).required(),
  JWT_EXPIRES_IN: Joi.string().default('8h'),
  CORS_ORIGIN: Joi.string().default('http://localhost:5173'),
  KTP_ENCRYPTION_KEY: Joi.string().hex().length(64).required(),
  AI_SERVICE_URL: Joi.string().uri().allow('').default(''),
  AI_SERVICE_API_KEY: Joi.string().allow('').default(''),
  AI_SERVICE_TIMEOUT_MS: Joi.number().default(8000),
}).unknown(true);

const { value, error } = schema.validate(process.env, { abortEarly: false });

if (error) {
  const missing = error.details.map((d) => `- ${d.message}`).join('\n');
  throw new Error(`Konfigurasi .env belum lengkap:\n${missing}`);
}

export const env = {
  nodeEnv: value.NODE_ENV,
  port: value.PORT,
  databaseUrl: value.DATABASE_URL,
  jwtSecret: value.JWT_SECRET,
  jwtExpiresIn: value.JWT_EXPIRES_IN,
  corsOrigins: value.CORS_ORIGIN.split(',').map((o) => o.trim()),
  ktpEncryptionKey: value.KTP_ENCRYPTION_KEY,
  aiService: {
    url: value.AI_SERVICE_URL,
    apiKey: value.AI_SERVICE_API_KEY,
    timeoutMs: value.AI_SERVICE_TIMEOUT_MS,
  },
};
