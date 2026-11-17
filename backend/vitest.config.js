import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // Nilai palsu khusus tes, bukan kredensial asli.
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'sqlserver://localhost:1433;database=test;user=sa;password=test',
      JWT_SECRET: 'tes-jwt-secret-minimal-32-karakter-xxxxxxxx',
      KTP_ENCRYPTION_KEY: '0'.repeat(64),
    },
  },
});
