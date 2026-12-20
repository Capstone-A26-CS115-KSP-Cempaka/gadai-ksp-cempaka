import fs from 'node:fs';
import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';

const baca = (alamat) =>
  fs.readFileSync(new URL(alamat, import.meta.url), 'utf8').replaceAll('\r\n', '\n');

describe('Dokumentasi API', () => {
  // Server online hanya menerima folder backend/, jadi Swagger di sana membaca salinan ini.
  it('salinan openapi.yaml sama dengan docs/openapi.yaml', () => {
    const sama = baca('../docs/openapi.yaml') === baca('../../docs/openapi.yaml');
    expect(sama, 'Jalankan `npm run openapi:salin` di folder backend').toBe(true);
  });

  it('Swagger menampilkan endpoint', async () => {
    const res = await request(createApp()).get('/api/docs/swagger-ui-init.js');
    expect(res.status).toBe(200);
    expect(res.text).toContain('"/analitik/tunggakan"');
  });
});
