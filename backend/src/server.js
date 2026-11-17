import { createApp } from './app.js';
import { env } from './config/env.js';

const app = createApp();

app.listen(env.port, () => {
  console.log(`gadai-backend berjalan di http://localhost:${env.port}/api/v1`);
  console.log(`Dokumentasi API: http://localhost:${env.port}/api/docs`);
});
