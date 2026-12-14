// Tes siapkanBerkas (jalur tanpa kanvas). Jalankan: npm test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MAKS_BYTE, siapkanBerkas } from './foto.js';

const FOTO = ['image/jpeg', 'image/png'];
const SEMUA = [...FOTO, 'application/pdf'];
const berkas = (type, size) => new File([new Uint8Array(size)], 'x', { type });

test('berkas ≤ 2 MB dipakai apa adanya, termasuk PDF', async () => {
  const jpg = berkas('image/jpeg', MAKS_BYTE);
  assert.equal(await siapkanBerkas(jpg, FOTO), jpg);
  const pdf = berkas('application/pdf', 1000);
  assert.equal(await siapkanBerkas(pdf, SEMUA), pdf);
});

test('jenis salah ditolak sesuai daftar', async () => {
  await assert.rejects(
    siapkanBerkas(berkas('application/pdf', 10), FOTO),
    /Foto harus JPG atau PNG/,
  );
  await assert.rejects(siapkanBerkas(berkas('image/gif', 10), SEMUA), /JPG, PNG, atau PDF/);
});

test('PDF > 2 MB ditolak (tidak bisa dikecilkan)', async () => {
  await assert.rejects(
    siapkanBerkas(berkas('application/pdf', MAKS_BYTE + 1), SEMUA),
    /maksimal 2 MB/,
  );
});
