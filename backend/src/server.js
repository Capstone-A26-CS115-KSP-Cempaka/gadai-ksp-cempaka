import { createApp } from './app.js';
import { env } from './config/env.js';
import { mulaiJadwalPrediksi } from './modules/prediksi/prediksi.jadwal.js';

const app = createApp();

app.listen(env.port, () => {
  console.log(`gadai-backend berjalan di http://localhost:${env.port}/api/v1`);
  console.log(`Dokumentasi API: http://localhost:${env.port}/api/docs`);
  mulaiJadwalPrediksi(); // prediksi tunggakan harian 00.30 WIB (FR-19)
});
